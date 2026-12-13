export const REDUCE_MOTION_STORAGE_KEY = "next_chess_reduce_motion_v1";

/**
 * Shared Motion tokens: transform and opacity transitions strictly within 150-450 ms.
 */
export const MOTION_DURATIONS = {
  fast: 0.16,
  normal: 0.22,
  moderate: 0.28,
  slow: 0.36,
} as const;

export const MOTION_EASE = {
  standard: [0.22, 1, 0.36, 1] as const,
  exit: [0.4, 0, 1, 1] as const,
};

export const MOTION_SPRING = {
  snappy: { type: "spring", stiffness: 420, damping: 32 } as const,
  gentle: { type: "spring", stiffness: 320, damping: 28 } as const,
};

export const MOTION_VIEWPORT = {
  once: true,
  amount: 0.2,
} as const;

export function readReduceMotionPreference(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(REDUCE_MOTION_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeReduceMotionPreference(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (enabled) {
      window.localStorage.setItem(REDUCE_MOTION_STORAGE_KEY, "1");
    } else {
      window.localStorage.removeItem(REDUCE_MOTION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function applyReduceMotionAttribute(enabled: boolean): void {
  if (typeof document === "undefined") return;
  if (enabled) {
    document.documentElement.dataset.reduceMotion = "true";
  } else {
    delete document.documentElement.dataset.reduceMotion;
  }
}
export const REDUCE_MOTION_STORAGE_KEY = "next_chess_reduce_motion_v1";

/**
 * Shared Motion tokens: transform and opacity transitions strictly within 150-450 ms.
 */
export const MOTION_DURATIONS = {
  fast: 0.16,
  normal: 0.22,
  moderate: 0.28,
  slow: 0.36,
} as const;

export const MOTION_EASE = {
  standard: [0.22, 1, 0.36, 1] as const,
  exit: [0.4, 0, 1, 1] as const,
};

export const MOTION_SPRING = {
  snappy: { type: "spring", stiffness: 420, damping: 32 } as const,
  gentle: { type: "spring", stiffness: 320, damping: 28 } as const,
};

export const MOTION_VIEWPORT = {
  once: true,
  amount: 0.2,
} as const;

export function readReduceMotionPreference(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(REDUCE_MOTION_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeReduceMotionPreference(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (enabled) {
      window.localStorage.setItem(REDUCE_MOTION_STORAGE_KEY, "1");
    } else {
      window.localStorage.removeItem(REDUCE_MOTION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function applyReduceMotionAttribute(enabled: boolean): void {
  if (typeof document === "undefined") return;
  if (enabled) {
    document.documentElement.dataset.reduceMotion = "true";
  } else {
    delete document.documentElement.dataset.reduceMotion;
  }
}

