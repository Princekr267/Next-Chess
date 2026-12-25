import { DIFFICULTY_CONFIGS, type DifficultyId } from "@/lib/engine/difficulty";

export interface LandingFeatureCard {
  id: string;
  title: string;
  description: string;
  href: string | null;
  ctaLabel: string;
  badge?: string;
  disabled?: boolean;
}

export interface BotTierInfo {
  id: Exclude<DifficultyId, "full">;
  label: string;
  skillLevel: number;
  ratingLabel: string;
  uciElo?: number;
  pct: number;
}

const PLAYABLE_BOT_IDS: readonly Exclude<DifficultyId, "full">[] = [
  "beginner",
  "easy",
  "medium",
  "hard",
  "expert",
];

/** Honest bot tier metadata derived strictly from `DIFFICULTY_CONFIGS`. */
export const LANDING_BOT_TIERS: readonly BotTierInfo[] = PLAYABLE_BOT_IDS.map(
  (id, idx) => {
    const cfg = DIFFICULTY_CONFIGS[id];
    const ratingLabel =
      cfg.uciElo !== undefined
        ? `~${cfg.uciElo}`
        : `Skill ${cfg.skillLevel} · d${cfg.searchLimit.type === "depth" ? cfg.searchLimit.depth : "?"}`;
    return {
      id,
      label: cfg.label,
      skillLevel: cfg.skillLevel,
      uciElo: cfg.uciElo,
      ratingLabel,
      pct: Math.round(((idx + 1) / PLAYABLE_BOT_IDS.length) * 100),
    };
  },
);

/**
 * Single typed landing feature catalogue backed by real app routes.
 * Items without a live route render disabled with "coming soon".
 */
export const LANDING_FEATURES: readonly LandingFeatureCard[] = [
  {
    id: "bots",
    title: "Calibrated Stockfish bots",
    description: `Offline in a browser Web Worker from ${DIFFICULTY_CONFIGS.beginner.label} (${LANDING_BOT_TIERS[0]!.ratingLabel}) up to ${DIFFICULTY_CONFIGS.expert.label} (${LANDING_BOT_TIERS[4]!.ratingLabel} Elo).`,
    href: "/play?mode=bot",
    ctaLabel: "Spar vs Bot",
  },
  {
    id: "local",
    title: "Pass & play on one board",
    description:
      "Share one screen across the table with optional face-to-face rotation, undo limits, hints, and local save recovery.",
    href: "/play?mode=local",
    ctaLabel: "Play local",
  },
  {
    id: "friend",
    title: "Private 6-character duels",
    description:
      "Invite friends by room code or link with live clocks, takeback requests, draw offers, and Elo tracking.",
    href: "/play?mode=friend",
    ctaLabel: "Duel a friend",
  },
  {
    id: "history",
    title: "History, replay & analysis",
    description:
      "Inspect completed games move by move with PGN replay and Stockfish evaluation in History.",
    href: "/history",
    ctaLabel: "Open history",
  },
  {
    id: "puzzles",
    title: "Tactical puzzles",
    description: "Hand-picked Lichess puzzles from beginner to advanced. Solve alone, or with a coach that explains each mistake.",
    href: "/puzzles",
    ctaLabel: "Solve puzzles",
  },
];

export interface LandingThemeHeadline {
  eyebrow: string;
  title: string;
  lead: string;
}

/** SSR zero-flash headline copy keyed by ThemeId (rendered behind CSS `[data-theme]`). */
export const LANDING_THEME_HEADLINES = {
  classic: {
    eyebrow: "Hearth · The Study",
    title: "Sit at the desk. Make the first move.",
    lead: "A private walnut study under one warm lamp. Play an opening right here against local Stockfish.",
  },
  frost: {
    eyebrow: "Frost · Winter Window",
    title: "Quiet glass. Clear position.",
    lead: "Open a clean winter board directly in your browser against the local Stockfish worker.",
  },
  summer: {
    eyebrow: "Solstice · Poolside Island",
    title: "Hello Summer, Time to Play.",
    lead: "Play a friend, spar against local Stockfish, or share one board across the table.",
  },
  monsoon: {
    eyebrow: "Verdant · Rain on Glass",
    title: "Calm chess behind the evening rain.",
    lead: "A quiet deep-green board lit by one warm lantern against local Stockfish.",
  },
} as const;
