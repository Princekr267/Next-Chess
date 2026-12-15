export interface ClockDialState {
  hourAngleDeg: number;
  minuteAngleDeg: number;
  secondAngleDeg: number;
  isCountdownWindow: boolean;
  countdownProgress: number;
  formattedCountdown: string;
  formattedTime: string;
}

export interface MidnightConfettiSpec {
  id: number;
  xPx: number;
  yPx: number;
  rotateDeg: number;
  delayMs: number;
  colorVar: string;
  widthPx: number;
  heightPx: number;
}

const CONFETTI_COLORS = [
  "var(--accent-brand)",
  "var(--ink-gold)",
  "var(--board-sq-light)",
  "var(--board-sq-dark)",
] as const;

function hashString(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createPrng(seed: string): () => number {
  let state = hashString(seed) || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) % 10_000) / 10_000;
  };
}

/**
 * Pure local-time dial calculator for the Midnight Hero Artifact.
 * During Dec 27 .. Dec 31 (local time), computes remaining time toward Jan 1 00:00:00
 * and circular countdown progress (`0..1`) without any React render dependencies.
 */
export function computeClockDialState(now: Date): ClockDialState {
  const hours = now.getHours();
  const minutes = now.getMinutes();
  const seconds = now.getSeconds();

  const hourAngleDeg = ((hours % 12) + minutes / 60) * 30;
  const minuteAngleDeg = (minutes + seconds / 60) * 6;
  const secondAngleDeg = seconds * 6;

  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  const formattedTime = `${hh}:${mm}`;

  const month = now.getMonth() + 1;
  const day = now.getDate();
  const isCountdownWindow = month === 12 && day >= 27 && day <= 31;

  if (!isCountdownWindow) {
    return {
      hourAngleDeg,
      minuteAngleDeg,
      secondAngleDeg,
      isCountdownWindow: false,
      countdownProgress: ((hours % 12) * 3600 + minutes * 60 + seconds) / 43_200,
      formattedCountdown: `Tournament Hall ${formattedTime}`,
      formattedTime,
    };
  }

  const nextJan1 = new Date(now.getFullYear() + 1, 0, 1, 0, 0, 0, 0);
  const windowStart = new Date(now.getFullYear(), 11, 27, 0, 0, 0, 0);
  const totalWindowMs = Math.max(1, nextJan1.getTime() - windowStart.getTime());
  const remainingMs = Math.max(0, nextJan1.getTime() - now.getTime());

  const totalSec = Math.floor(remainingMs / 1000);
  const remHours = Math.floor(totalSec / 3600);
  const remMin = Math.floor((totalSec % 3600) / 60);
  const remSec = totalSec % 60;

  return {
    hourAngleDeg,
    minuteAngleDeg,
    secondAngleDeg,
    isCountdownWindow: true,
    countdownProgress: Math.min(1, Math.max(0, 1 - remainingMs / totalWindowMs)),
    formattedCountdown: `${remHours}h ${String(remMin).padStart(2, "0")}m ${String(remSec).padStart(2, "0")}s to New Year`,
    formattedTime,
  };
}

/**
 * Returns true strictly when viewer local time crosses Dec 31 -> Jan 1 00:00.
 */
export function didCrossMidnightNewYear(prev: Date, next: Date): boolean {
  const wasDec31 = prev.getMonth() === 11 && prev.getDate() === 31;
  const isJan1Midnight =
    next.getMonth() === 0 &&
    next.getDate() === 1 &&
    next.getHours() === 0 &&
    next.getMinutes() === 0;
  return wasDec31 && isJan1Midnight;
}

/**
 * Deterministic bounded confetti slip layout (`<= 32` pieces max, palette-matched
 * via CSS variables) for one-shot Midnight win moments.
 */
export function buildMidnightConfettiSpecs(
  seed: string,
  count = 24,
): MidnightConfettiSpec[] {
  const capped = Math.min(32, Math.max(8, count));
  const rand = createPrng(seed);
  const items: MidnightConfettiSpec[] = [];

  for (let i = 0; i < capped; i += 1) {
    const angle = (-Math.PI * 0.9) + rand() * (Math.PI * 0.8);
    const speed = 42 + rand() * 88;
    const xPx = Math.round(Math.cos(angle) * speed * 1.35);
    const yPx = Math.round(Math.sin(angle) * speed - 18);
    items.push({
      id: i,
      xPx,
      yPx,
      rotateDeg: Math.round((rand() - 0.5) * 420),
      delayMs: Math.round(rand() * 140),
      colorVar: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      widthPx: rand() > 0.45 ? 7 : 5,
      heightPx: rand() > 0.5 ? 4 : 3,
    });
  }

  return items;
}
