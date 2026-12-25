import type { ThemeId } from "./types";

const REVEAL_MS = 760;
/** Longest wait for a season's stylesheet before the change goes ahead anyway. */
const STYLE_WAIT_MS = 400;
/** Lets the new season's scenery mount before it is shown. */
const MOUNT_WAIT_MS = 50;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const loadStyles = (themeId: ThemeId): Promise<unknown> => {
  if (themeId === "frost") return import("@/styles/themes/frost.css");
  if (themeId === "monsoon") return import("@/styles/themes/monsoon.css");
  if (themeId === "summer") return import("@/styles/themes/summer.css");
  return Promise.resolve();
};

/** Radius of a circle at (x, y) that covers the whole viewport. */
export function coverRadius(x: number, y: number, width: number, height: number): number {
  return Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
}

/** Centre of the control that was used, or of the screen when there is none. */
function revealOrigin(): { x: number; y: number } {
  const el = document.activeElement;
  const box = el && el !== document.body ? el.getBoundingClientRect() : null;
  if (!box || !box.width || box.width > window.innerWidth * 0.8) {
    return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  }
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

export const canRevealTheme = () =>
  typeof document !== "undefined" && typeof document.startViewTransition === "function" && !document.hidden;

/**
 * The new season spreads over the page from the control that chose it.
 * `apply` must change the page synchronously.
 */
export async function revealTheme(themeId: ThemeId, apply: () => void): Promise<void> {
  const root = document.documentElement;
  const { x, y } = revealOrigin();
  await Promise.race([loadStyles(themeId).catch(() => {}), wait(STYLE_WAIT_MS)]);
  root.dataset.themeReveal = "true";
  const transition = document.startViewTransition(async () => {
    apply();
    await wait(MOUNT_WAIT_MS);
  });
  try {
    await transition.ready;
    const radius = coverRadius(x, y, window.innerWidth, window.innerHeight);
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: REVEAL_MS, easing: "cubic-bezier(0.5, 0, 0.15, 1)", fill: "both", pseudoElement: "::view-transition-new(root)" },
    );
  } catch {
    // The browser skipped the effect (hidden tab, or a newer change). The theme is set either way.
  }
  await transition.finished.catch(() => {});
  delete root.dataset.themeReveal;
}
