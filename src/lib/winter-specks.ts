export interface WinterSpeck {
  id: number;
  /** Horizontal viewport percentage (3..97). */
  leftPct: number;
  /** Vertical viewport percentage (70% in 65..97 lower 35% of screen). */
  topPct: number;
  /** Dot diameter in px (1..3). */
  sizePx: number;
  /** Resting opacity (0.15..0.5). */
  opacity: number;
  /** Transform sway amplitude in px. */
  driftXPx: number;
  /** Subtle vertical drift amplitude in px. */
  driftYPx: number;
  /** CSS transform loop duration in seconds (14..30). */
  durationSec: number;
  /** Negative start offset delay in seconds so motion starts staggered. */
  delaySec: number;
  /** True only for the first mobileCap specks so mobile renders <= 10 dots. */
  showOnMobile: boolean;
}

export interface WinterSpecksOptions {
  count?: number;
  mobileCount?: number;
}

function hashSeed(seed: string | number): number {
  const input = String(seed);
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createPrng(seed: string | number): () => number {
  let state = hashSeed(seed) || 1;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Generates deterministic, uneven, sparse specks anchored predominantly (~70%) to
 * the lower 35% of the viewport for calm screens only.
 */
export function generateWinterSpecks(
  seed: string | number = "next-chess-specks",
  options: WinterSpecksOptions = {},
): WinterSpeck[] {
  const count = Math.min(24, Math.max(1, Math.round(options.count ?? 22)));
  const mobileCount = Math.min(
    10,
    Math.min(count, Math.max(1, Math.round(options.mobileCount ?? 10))),
  );
  const rand = createPrng(`${seed}:${count}:${mobileCount}`);

  // Guarantee ~70% lower-area density both within the first 10 mobile specks and overall
  const mobileLowerCutoff = Math.round(mobileCount * 0.7);
  const desktopLowerTotal = Math.round(count * 0.7);
  const extraLowerCutoff = mobileCount + Math.max(0, desktopLowerTotal - mobileLowerCutoff);

  const specks: WinterSpeck[] = [];
  for (let i = 0; i < count; i++) {
    const inLowerArea =
      i < mobileCount ? i < mobileLowerCutoff : i < extraLowerCutoff;

    const leftPct = round2(4 + rand() * 92);
    const topPct = inLowerArea
      ? round2(65 + rand() * 32) // 65%..97% -> lower ~35%
      : round2(28 + rand() * 35); // 28%..63% sparse mid-upper specks
    const sizePx = round2(1 + rand() * 2); // 1..3 px
    const opacity = round2(0.15 + rand() * 0.35); // 0.15..0.50
    const swaySign = rand() < 0.5 ? -1 : 1;
    const driftXPx = round2(swaySign * (6 + rand() * 10));
    const driftYPx = round2(-6 - rand() * 10);
    const durationSec = round2(14 + rand() * 16); // 14..30 s
    const delaySec = round2(-rand() * durationSec);

    specks.push({
      id: i,
      leftPct,
      topPct,
      sizePx,
      opacity,
      driftXPx,
      driftYPx,
      durationSec,
      delaySec,
      showOnMobile: i < mobileCount,
    });
  }

  return specks;
}
