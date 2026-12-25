import { shadeBlade, type BladeKind } from "./blade-shader";

export interface SprayLeaf {
  kind: BladeKind;
  /** Stem position in the spray's 120 x 120 box. */
  x: number;
  y: number;
  length: number;
  width: number;
  rotation: number;
  arc: number;
}

export const SPRAY_BOX = 120;
const SLICES = 22;
const RAD = Math.PI / 180;

/** Small still sprig for a card's corner, lit from the upper right. */
export function paintSpray(canvas: HTMLCanvasElement, leaves: readonly SprayLeaf[], pixels: number, frosted = false): boolean {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  canvas.width = canvas.height = Math.round(pixels);
  const density = pixels / SPRAY_BOX;
  leaves.forEach((leaf, index) => {
    const a = -(leaf.rotation + leaf.arc * 0.4) * RAD;
    const local = (x: number, y: number): [number, number] => [
      x * Math.cos(a) - y * Math.sin(a),
      x * Math.sin(a) + y * Math.cos(a),
    ];
    const job = shadeBlade({
      seed: 331 + index * 97 + Math.round(leaf.length),
      kind: leaf.kind,
      length: leaf.length * density,
      width: leaf.width * density,
      light: local(0.62, -0.78),
      sky: local(0, -1),
      glow: 0.86,
      haze: 0,
      tone: 1.04,
      blur: 0,
      beads: leaf.kind === "fern" ? 6 : 13,
    });
    let result = job.next();
    while (!result.done) result = job.next();
    const { width, height, stemRow, colour } = result.value;
    const sprite = document.createElement("canvas");
    sprite.width = width;
    sprite.height = height;
    const paint = sprite.getContext("2d");
    if (!paint) return;
    const image = paint.createImageData(width, height);
    image.data.set(colour);
    paint.putImageData(image, 0, 0);

    const rows = height / SLICES;
    let x = leaf.x * density + stemRow * Math.sin(leaf.rotation * RAD);
    let y = leaf.y * density - stemRow * Math.cos(leaf.rotation * RAD);
    for (let k = 0; k < SLICES; k += 1) {
      const u = Math.max(0, (k * rows - stemRow) / (leaf.length * density));
      const angle = (leaf.rotation + leaf.arc * u) * RAD;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      ctx.setTransform(cos, sin, -sin, cos, x, y);
      const tail = Math.min(rows + 1.5, height - k * rows);
      ctx.drawImage(sprite, 0, k * rows, width, tail, -width / 2, 0, width, tail);
      x += -sin * rows;
      y += cos * rows;
    }
  });
  if (frosted) frost(ctx, canvas.width);
  return true;
}

/** Hoarfrost: green turns to cold grey-blue, and rime gathers along every upper edge. */
function frost(ctx: CanvasRenderingContext2D, size: number): void {
  const image = ctx.getImageData(0, 0, size, size);
  const { data } = image;
  const alpha = Uint8Array.from({ length: size * size }, (_, i) => data[i * 4 + 3]);
  const rim = Math.max(2, Math.round(size / 90));
  for (let i = 0; i < alpha.length; i += 1) {
    if (alpha[i] === 0) continue;
    const o = i * 4;
    const light = Math.min(1, (data[o] * 0.3 + data[o + 1] * 0.59 + data[o + 2] * 0.11) / 150);
    const above = i >= rim * size ? alpha[i - rim * size] : 0;
    const cold = Math.min(1, light * 0.8 + (1 - above / 255) * 0.55);
    data[o] = 40 + 196 * cold;
    data[o + 1] = 68 + 178 * cold;
    data[o + 2] = 88 + 163 * cold;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.putImageData(image, 0, 0);
}
