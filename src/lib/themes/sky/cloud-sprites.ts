import {
  buildCloud,
  CLOUD_SEEDS,
  leftLightShare,
  type CloudMasks,
  type CloudTones,
} from "./cloud-field";

/** Longest stretch of work per idle slot; the spec allows 50 ms. */
export const CLOUD_CHUNK_MS = 12;

/** Alpha-only canvases for one shape, tinted later for the time of day. */
export interface CloudSprite {
  width: number;
  height: number;
  body: HTMLCanvasElement;
  litLeft: HTMLCanvasElement;
  litRight: HTMLCanvasElement;
  under: HTMLCanvasElement;
}

/** Runs a paused generator for at most `budgetMs`. */
export function runChunk<T>(
  work: Generator<void, T>,
  budgetMs: number,
  now: () => number = () => performance.now(),
): IteratorResult<void, T> {
  const started = now();
  for (;;) {
    const result = work.next();
    if (result.done || now() - started >= budgetMs) return result;
  }
}

/** The short timeout keeps progress going beside a busy 3D hero. */
function whenIdle(run: () => void): void {
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(run, { timeout: 60 });
  } else {
    window.setTimeout(run, 30);
  }
}

function maskCanvas(alpha: Uint8ClampedArray, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is unavailable");
  const image = ctx.createImageData(width, height);
  for (let i = 0; i < alpha.length; i += 1) image.data[i * 4 + 3] = alpha[i];
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function toSprite(m: CloudMasks): CloudSprite {
  const make = (alpha: Uint8ClampedArray) => maskCanvas(alpha, m.width, m.height);
  return {
    width: m.width,
    height: m.height,
    body: make(m.body),
    litLeft: make(m.litLeft),
    litRight: make(m.litRight),
    under: make(m.under),
  };
}

let pending: Array<Promise<CloudSprite>> | null = null;

/**
 * Builds every shape once per visit, in idle time, one after another. Each has
 * its own promise, so clouds can appear as soon as their shape is done.
 */
export function loadCloudSprites(): ReadonlyArray<Promise<CloudSprite>> {
  if (pending) return pending;
  let previous: Promise<unknown> = Promise.resolve();
  pending = CLOUD_SEEDS.map((seed) => {
    const sprite = previous.then(
      () =>
        new Promise<CloudSprite>((resolve, reject) => {
          const work = buildCloud(seed);
          const slot = () => {
            try {
              const result = runChunk(work, CLOUD_CHUNK_MS);
              if (result.done) resolve(toSprite(result.value));
              else whenIdle(slot);
            } catch (error) {
              reject(error);
            }
          };
          whenIdle(slot);
        }),
    );
    // Readers stop at the first failure, so the rest must not go unhandled.
    sprite.catch(() => {});
    previous = sprite;
    return sprite;
  });
  return pending;
}

let scratch: HTMLCanvasElement | null = null;

/** Paints one tinted cloud: shaded body, warm underside, then sunlight. */
export function paintCloud(
  target: HTMLCanvasElement,
  sprite: CloudSprite,
  tones: CloudTones,
  phase: number,
): void {
  scratch ??= document.createElement("canvas");
  if (scratch.width !== sprite.width || scratch.height !== sprite.height) {
    scratch.width = sprite.width;
    scratch.height = sprite.height;
  }
  if (target.width !== sprite.width || target.height !== sprite.height) {
    target.width = sprite.width;
    target.height = sprite.height;
  }
  const out = target.getContext("2d");
  const tmp = scratch.getContext("2d");
  if (!out || !tmp) return;
  const { width, height } = sprite;
  const left = leftLightShare(phase);

  const layer = (colour: string, masks: ReadonlyArray<readonly [HTMLCanvasElement, number]>) => {
    tmp.globalCompositeOperation = "source-over";
    tmp.globalAlpha = 1;
    tmp.clearRect(0, 0, width, height);
    tmp.globalCompositeOperation = "lighter";
    for (const [mask, strength] of masks) {
      tmp.globalAlpha = strength;
      tmp.drawImage(mask, 0, 0);
    }
    tmp.globalAlpha = 1;
    tmp.globalCompositeOperation = "source-in";
    tmp.fillStyle = colour;
    tmp.fillRect(0, 0, width, height);
    out.drawImage(tmp.canvas, 0, 0);
  };

  out.globalCompositeOperation = "source-over";
  out.clearRect(0, 0, width, height);
  layer(tones.shade, [[sprite.body, 1]]);
  // Light lands on the cloud only, so soft edges keep their softness.
  out.globalCompositeOperation = "source-atop";
  layer(tones.under, [[sprite.under, tones.underStrength]]);
  layer(tones.light, [
    [sprite.litLeft, left],
    [sprite.litRight, 1 - left],
  ]);
}
