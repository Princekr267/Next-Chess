export type ThemeId =
  | "classic"
  | "frost"
  | "summer"
  | "monsoon";

export type ThemeCategory = "season" | "standalone";

export type ThemeStatus = "live" | "planned";

export interface ThemeDateWindow {
  /** Local 1-based month (1-12) and day (1-31) when seasonal auto-activation starts (inclusive). */
  startMonth: number;
  startDay: number;
  /** Local 1-based month (1-12) and day (1-31) when seasonal auto-activation ends (inclusive). */
  endMonth: number;
  endDay: number;
}

export interface ThemeVoiceSlots {
  greeting: string;
  resultWin: string;
  resultDraw: string;
  resultLoss: string;
  loadingHistory: string;
  emptyFriends: string;
  emptyHistory: string;
  notFoundHeadline: string;
}

export interface ThemeMotionProfile {
  /** Display label describing motion feel (e.g. "crisp-then-settled"). */
  character: string;
  ease: string;
  durationScale: number;
  arriveDurationMs: number;
  startDurationMs: number;
  checkDurationMs: number;
  resultDurationMs: number;
}

export interface ThemeContrastPalette {
  /** Primary page canvas background */
  bg: string;
  /** Primary light ink on dark surface */
  inkLight: string;
  /** Primary dark surface panel (cards/chrome) */
  darkSurface: string;
  /** Light surface panel (canvas cards) */
  lightSurface: string;
  /** Dark ink on light surface */
  inkDark: string;
  /** Accent / interactive highlight */
  accent: string;
  /** Board light square fill */
  boardLight: string;
  /** Board dark square fill */
  boardDark: string;
  /** Board white piece light fill */
  pieceWhite: string;
  /** Board black piece dark fill */
  pieceBlack: string;
  /** Board last-move highlight overlay (composited over light/dark squares) */
  highlightLastMove: string;
  /** Board check highlight color */
  highlightCheck: string;
  /** Board legal-move indicator dot color */
  highlightLegalDot: string;
  /** Board drop/selected highlight color */
  highlightSelected: string;
}

export interface ThemePreferences {
  mode: "auto" | "manual" | "off";
  themeId?: ThemeId;
  reduceEffects?: boolean;
}

export type ThemeSoundEvent = "move" | "capture" | "check" | "start" | "win" | "lose";

export type ThemeSoundBrief = Record<ThemeSoundEvent, string>;

export type AudioPackId =
  | "classic"
  | "frost"
  | "summer"
  | "monsoon";

export interface ThemeAudioMeta {
  /** Pack identifier used to dynamically import music recipes and select SFX timbre. */
  packId: AudioPackId;
  /** Human-readable sound pack label shown in UI controls. */
  label: string;
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  blurb: string;
  category: ThemeCategory;
  status: ThemeStatus;
  themeColor: string;
  window: ThemeDateWindow | null;
  fx: readonly string[];
  soundPack: string;
  soundBrief: ThemeSoundBrief;
  audio: ThemeAudioMeta;
  voice: ThemeVoiceSlots;
  motion: ThemeMotionProfile;
  palette: ThemeContrastPalette;
}
