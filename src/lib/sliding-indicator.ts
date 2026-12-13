export const NAV_OPTIMISTIC_REVERT_MS = 3_000;

export interface IndicatorMetrics {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type IndicatorCssVars = Record<"--ind-x" | "--ind-y" | "--ind-w" | "--ind-h", string>;

function roundPx(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

/**
 * Pure helper converting element metrics into CSS custom properties (`--ind-*`).
 */
export function computeIndicatorVars(metrics: IndicatorMetrics): IndicatorCssVars {
  return {
    "--ind-x": `${roundPx(metrics.x)}px`,
    "--ind-y": `${roundPx(metrics.y)}px`,
    "--ind-w": `${roundPx(Math.max(0, metrics.width))}px`,
    "--ind-h": `${roundPx(Math.max(0, metrics.height))}px`,
  };
}

/**
 * Measures `item` position and size relative to `container` using layout offsets
 * (`offsetLeft`/`offsetTop`/`offsetWidth`/`offsetHeight`), adjusting for scroll
 * offsets when nested inside scrollable wrappers. Must only be called in effects
 * or observers, never during React render.
 */
export function measureItemRelativeToContainer(
  container: HTMLElement,
  item: HTMLElement,
): IndicatorMetrics {
  let x = item.offsetLeft;
  let y = item.offsetTop;

  let parent = item.offsetParent as HTMLElement | null;
  while (parent && parent !== container && container.contains(parent)) {
    x += parent.offsetLeft - parent.scrollLeft;
    y += parent.offsetTop - parent.scrollTop;
    parent = parent.offsetParent as HTMLElement | null;
  }

  // Account for any non-positioned scrollable ancestor between item and container
  let ancestor = item.parentElement;
  while (ancestor && ancestor !== container && container.contains(ancestor)) {
    if (ancestor !== item.offsetParent) {
      x -= ancestor.scrollLeft;
      y -= ancestor.scrollTop;
    }
    ancestor = ancestor.parentElement;
  }

  return {
    x,
    y,
    width: item.offsetWidth,
    height: item.offsetHeight,
  };
}
