export type PowerTierName = "high" | "low" | "fallback";

export interface PowerTierSignals {
  hardwareConcurrency?: number | null;
  deviceMemoryGb?: number | null;
  coarsePointer?: boolean;
  viewportWidth?: number;
  measuredAvgFrameMs?: number | null;
  reduceEffects?: boolean;
  reduceMotion?: boolean;
}

export interface PowerTierConfig {
  tier: PowerTierName;
  maxDpr: number;
  shadows: boolean;
  particleScale: number;
  showP5Touches: boolean;
  lightCount: 2 | 3;
  useSvgFallback: boolean;
}

/** Explicit P7 thresholds for degrading WebGL/effects on constrained devices. */
export const POWER_TIER_THRESHOLDS = {
  lowConcurrency: 4,
  fallbackConcurrency: 2,
  lowMemoryGb: 4,
  fallbackMemoryGb: 2,
  smallViewportPx: 768,
  slowFrameMs: 28,
  criticalFrameMs: 45,
} as const;

/**
 * Pure function choosing a rendering power tier from hardware, pointer,
 * preference, and frame-timing signals.
 */
export function resolvePowerTier(signals: PowerTierSignals): PowerTierConfig {
  const hc = signals.hardwareConcurrency;
  const mem = signals.deviceMemoryGb;
  const frameMs = signals.measuredAvgFrameMs;

  const isCritical =
    (typeof frameMs === "number" && frameMs > POWER_TIER_THRESHOLDS.criticalFrameMs) ||
    (typeof hc === "number" && hc > 0 && hc <= POWER_TIER_THRESHOLDS.fallbackConcurrency) ||
    (typeof mem === "number" && mem > 0 && mem <= POWER_TIER_THRESHOLDS.fallbackMemoryGb);

  if (isCritical) {
    return {
      tier: "fallback",
      maxDpr: 1,
      shadows: false,
      particleScale: 0,
      showP5Touches: false,
      lightCount: 2,
      useSvgFallback: true,
    };
  }

  const isLow =
    Boolean(signals.reduceEffects) ||
    Boolean(signals.reduceMotion) ||
    (typeof hc === "number" && hc > 0 && hc <= POWER_TIER_THRESHOLDS.lowConcurrency) ||
    (typeof mem === "number" && mem > 0 && mem <= POWER_TIER_THRESHOLDS.lowMemoryGb) ||
    Boolean(
      signals.coarsePointer &&
        typeof signals.viewportWidth === "number" &&
        signals.viewportWidth < POWER_TIER_THRESHOLDS.smallViewportPx,
    ) ||
    (typeof frameMs === "number" && frameMs > POWER_TIER_THRESHOLDS.slowFrameMs);

  if (isLow) {
    return {
      tier: "low",
      maxDpr: 1,
      shadows: false,
      particleScale: 0,
      showP5Touches: false,
      lightCount: 2,
      useSvgFallback: false,
    };
  }

  return {
    tier: "high",
    maxDpr: 2,
    shadows: true,
    particleScale: 1,
    showP5Touches: true,
    lightCount: 3,
    useSvgFallback: false,
  };
}

/** Reads browser signals safely (returns high-tier defaults during SSR). */
export function readBrowserPowerSignals(
  overrides?: Pick<PowerTierSignals, "reduceEffects" | "reduceMotion" | "measuredAvgFrameMs">,
): PowerTierSignals {
  if (typeof window === "undefined") {
    return { ...overrides };
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  const coarsePointer =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;
  return {
    hardwareConcurrency: typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : null,
    deviceMemoryGb: typeof nav.deviceMemory === "number" ? nav.deviceMemory : null,
    coarsePointer,
    viewportWidth: window.innerWidth,
    ...overrides,
  };
}
