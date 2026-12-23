/**
 * Seeded PRNG (mulberry32) so any seed deterministically reproduces the same piece.
 * Never use `Math.random()` inside music composition.
 */
export interface SeededRng {
  /** Uniform float in [0, 1). */
  next: () => number;
  /** Integer in [min, max] inclusive. */
  int: (min: number, max: number) => number;
  /** Picks one element from a non-empty array. */
  pick: <T>(items: readonly T[]) => T;
  /** Returns true with given probability p in [0, 1]. */
  chance: (p: number) => boolean;
}

export function createRng(seed: number): SeededRng {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    pick: <T>(items: readonly T[]) => items[Math.floor(next() * items.length)] as T,
    chance: (p: number) => next() < p,
  };
}

export function nextRandomSeed(prevSeed = 0): number {
  const step = Math.floor(Date.now() % 8999) + 1;
  const candidate = ((prevSeed * 1664525 + 1013904223 + step) >>> 0) % 9999 + 1;
  return candidate === prevSeed ? (candidate % 9999) + 1 : candidate;
}

export function formatNowPlaying(
  themeName: string,
  titleWords: readonly string[],
  seed: number,
): string {
  const rng = createRng(seed * 7919 + 17);
  const word = titleWords.length > 0 ? rng.pick(titleWords) : "Study";
  return `${themeName} — ${word} #${seed}`;
}
