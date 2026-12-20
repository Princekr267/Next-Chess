import { DIFFICULTY_CONFIGS } from "@/lib/engine/difficulty";

export type SeasonFeatureVisual = "steps" | "board" | "rounds";

export interface SeasonFeature {
  id: string;
  title: string;
  description: string;
  href: string;
  ctaLabel: string;
  keywords: readonly string[];
  visual: SeasonFeatureVisual;
}

export interface StoryChapter {
  id: string;
  label: string;
  headline: string;
  lead: string;
  ctaLabel?: string;
  ctaHref?: string;
}

export const STORY_CHAPTERS: readonly StoryChapter[] = [
  {
    id: "overview",
    label: "Board overview",
    headline: "Hello Summer, Time to Play.",
    lead: "Play a friend, spar against local Stockfish, or share one board across the table.",
  },
  {
    id: "opening",
    label: "Opening duel",
    headline: "Every move plays out in the sun.",
    lead: "Open a private 6-character room code with live clocks and sync, or pass one device locally.",
    ctaLabel: "Play a friend",
    ctaHref: "/play?mode=friend",
  },
  {
    id: "golden-hour",
    label: "Golden hour study",
    headline: "Sharpen up against calibrated bots.",
    lead: `From ${DIFFICULTY_CONFIGS.beginner.label} warmups up to ${DIFFICULTY_CONFIGS.expert.label} (~${DIFFICULTY_CONFIGS.expert.uciElo} Elo) locally in Stockfish WASM.`,
    ctaLabel: "Spar vs Bot",
    ctaHref: "/play?mode=bot",
  },
] as const;

export const seasonFeatures: readonly SeasonFeature[] = [
  {
    id: "bots",
    title: "Calibrated AI Bots",
    description: `From ${DIFFICULTY_CONFIGS.beginner.label} warmups up to ${DIFFICULTY_CONFIGS.expert.label} (~${DIFFICULTY_CONFIGS.expert.uciElo} Elo) in local Stockfish WASM with zero lag.`,
    href: "/play?mode=bot",
    ctaLabel: "Spar vs Bot",
    keywords: [
      "bot",
      "bots",
      "ai",
      "engine",
      "stockfish",
      "elo",
      "beginner",
      "expert",
      "spar",
      "offline",
      "practice",
    ],
    visual: "steps",
  },
  {
    id: "friend-duel",
    title: "Online Friend Duels",
    description:
      "Create a private 6-character room code with live clocks, move sync, and rematch offers when you sign in.",
    href: "/play?mode=friend",
    ctaLabel: "Duel a friend",
    keywords: [
      "friend",
      "friends",
      "duel",
      "online",
      "room",
      "code",
      "multiplayer",
      "live",
      "clock",
      "rematch",
    ],
    visual: "board",
  },
  {
    id: "local-board",
    title: "Pass & Play Local Board",
    description:
      "Share one screen for casual across-the-table games with optional flipped headers, no sign-in needed.",
    href: "/play?mode=local",
    ctaLabel: "Play local",
    keywords: [
      "local",
      "pass",
      "play",
      "couch",
      "guest",
      "board",
      "two",
      "offline",
      "modes",
      "history",
      "analysis",
    ],
    visual: "rounds",
  },
] as const;

/** Filters Summer feature cards by keyword substring (empty query matches all). */
export function matchesSeasonFeature(feature: SeasonFeature, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  if (feature.title.toLowerCase().includes(q)) return true;
  if (feature.description.toLowerCase().includes(q)) return true;
  return feature.keywords.some((kw) => kw.includes(q));
}

export const BOT_LEVEL_BARS = [
  { label: DIFFICULTY_CONFIGS.beginner.label, heightPct: 24 },
  { label: DIFFICULTY_CONFIGS.easy.label, heightPct: 42 },
  { label: DIFFICULTY_CONFIGS.medium.label, heightPct: 60 },
  { label: DIFFICULTY_CONFIGS.hard.label, heightPct: 78 },
  { label: DIFFICULTY_CONFIGS.expert.label, heightPct: 100 },
] as const;

/**
 * Quiet 6x6 ceramic miniature depicting an Italian-style center skirmish.
 * Tuple: [unicode glyph, side ("w" | "b")].
 */
export const MINI_BOARD_PIECES: Readonly<Record<string, readonly [string, "w" | "b"]>> = {
  "4,0": ["\u265A\uFE0E", "b"],
  "3,1": ["\u265F\uFE0E", "b"],
  "2,1": ["\u265F\uFE0E", "b"],
  "2,2": ["\u265B\uFE0E", "w"],
  "0,3": ["\u265C\uFE0E", "w"],
  "4,4": ["\u265A\uFE0E", "w"],
  "5,2": ["\u265E\uFE0E", "w"],
};

export const MINI_BOARD_HIGHLIGHT_KEY = "3,0";
