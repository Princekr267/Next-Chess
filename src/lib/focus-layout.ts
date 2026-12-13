export interface FocusBoardSizeInput {
  viewportWidth: number;
  viewportHeight: number;
  isMobile: boolean;
  isLandscape: boolean;
  /** True when the player strips include an inline/compact captured pieces row. */
  hasCapturedRow?: boolean;
  /** True when both player strips carry their own 44px action row (e.g. Local pass-and-play). */
  twoRowStrips?: boolean;
}

const MIN_BOARD_PX = 200;
const MAX_DESKTOP_BOARD_PX = 820;

/**
 * Pure sizing function for Focus mode's square outer board wrapper (including coordinates frame).
 * Ensures the board scales to the largest square that keeps both player strips and controls
 * visible inside `100dvh` with zero page scrolling at 320px+, portrait, landscape, and desktop.
 */
export function computeFocusBoardSize({
  viewportWidth,
  viewportHeight,
  isMobile,
  isLandscape,
  hasCapturedRow = false,
  twoRowStrips = false,
}: FocusBoardSizeInput): number {
  const safeW = Number.isFinite(viewportWidth) && viewportWidth > 0 ? viewportWidth : 360;
  const safeH = Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 640;

  // Compact second row on strips only adds modest height in mobile when rendered.
  const capturedExtraH = hasCapturedRow ? (isMobile ? 28 : 26) : 0;

  if (isMobile && isLandscape) {
    // Left column (top strip + board + bottom strip) + right vertical controls rail (~120px)
    const availW = safeW - 140;
    const availH = safeH - (108 + capturedExtraH);
    return Math.max(MIN_BOARD_PX, Math.floor(Math.min(availW, availH, 520)));
  }

  if (isMobile) {
    // Vertical stack: slim top bar + 2 strips (+ second action row when twoRowStrips is true)
    const availW = safeW - 16;
    const chromeH = twoRowStrips ? 250 : 188;
    const availH = safeH - (chromeH + capturedExtraH);
    return Math.max(MIN_BOARD_PX, Math.floor(Math.min(availW, availH, 540)));
  }

  // Desktop: centered board + 2 strips + reserve side clearance for floating icon rail
  const availW = safeW - 168;
  const desktopChromeH = twoRowStrips ? 256 : 176;
  const availH = safeH - (desktopChromeH + capturedExtraH);
  return Math.max(MIN_BOARD_PX, Math.floor(Math.min(availW, availH, MAX_DESKTOP_BOARD_PX)));
}
