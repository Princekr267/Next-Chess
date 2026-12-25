import rawDataset from "../../../puzzle.json";
import type { PuzzleDifficulty, PuzzleItem } from "./types";

interface RawLichessRow {
  row_idx: number;
  row: {
    PuzzleId: string;
    GameId: string;
    FEN: string;
    Moves: string;
    Rating: number;
    RatingDeviation: number;
    Popularity: number;
    NbPlays: number;
    Themes: string[];
    OpeningTags: string[];
  };
}

interface RawLichessDataset {
  rows: RawLichessRow[];
}

export interface DifficultyMeta {
  id: PuzzleDifficulty;
  label: string;
  ratingRangeLabel: string;
  description: string;
  startingRating: number;
  minRating: number;
  maxRating: number;
}

export const DIFFICULTY_META: Record<PuzzleDifficulty, DifficultyMeta> = {
  beginner: {
    id: "beginner",
    label: "Beginner",
    ratingRangeLabel: "Under 1200",
    description: "One-move tactics, hanging pieces, and crisp mate-in-1 patterns.",
    startingRating: 900,
    minRating: 0,
    maxRating: 1199,
  },
  intermediate: {
    id: "intermediate",
    label: "Intermediate",
    ratingRangeLabel: "1200 – 1700",
    description: "Forks, pins, skewers, deflections, and multi-move combinations.",
    startingRating: 1400,
    minRating: 1200,
    maxRating: 1700,
  },
  advanced: {
    id: "advanced",
    label: "Advanced",
    ratingRangeLabel: "1700+",
    description: "Deep sacrifices, quiet moves, and high-precision calculation.",
    startingRating: 1850,
    minRating: 1701,
    maxRating: 4000,
  },
};

export function categorizePuzzleRating(rating: number): PuzzleDifficulty {
  if (rating < 1200) return "beginner";
  if (rating <= 1700) return "intermediate";
  return "advanced";
}

const THEME_OVERRIDES: Record<string, string> = {
  mateIn1: "Mate in 1",
  mateIn2: "Mate in 2",
  mateIn3: "Mate in 3",
  mateIn4: "Mate in 4",
  oneMove: "One Move",
  veryLong: "Deep Line",
  backRankMate: "Back Rank Mate",
  discoveredAttack: "Discovered Attack",
  doubleCheck: "Double Check",
  kingsideAttack: "Kingside Attack",
  queensideAttack: "Queenside Attack",
  hangingPiece: "Hanging Piece",
  exposedKing: "Exposed King",
  xRayAttack: "X-Ray Attack",
  smotheredMate: "Smothered Mate",
  hookMate: "Hook Mate",
  arabianMate: "Arabian Mate",
};

export function formatThemeLabel(theme: string): string {
  if (THEME_OVERRIDES[theme]) return THEME_OVERRIDES[theme];
  return theme
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());
}

const GENERIC_THEMES = new Set([
  "short",
  "long",
  "veryLong",
  "oneMove",
  "crushing",
  "advantage",
  "equality",
  "opening",
  "middlegame",
  "endgame",
  "master",
  "masterVsMaster",
  "superGM",
]);

/** False for labels about length, phase or source, such as "short" or "master". */
export function isTacticTheme(theme: string): boolean {
  return !GENERIC_THEMES.has(theme);
}

/** What a puzzle trains, without labels such as "advantage" or "short". */
export function getTacticThemes(puzzle: Pick<PuzzleItem, "themes">): string[] {
  const tactics = puzzle.themes.filter(isTacticTheme);
  return tactics.length > 0 ? tactics : puzzle.themes;
}

const MATE_THEMES = new Set([
  "mate",
  "mateIn1",
  "mateIn2",
  "mateIn3",
  "mateIn4",
  "mateIn5",
]);

const TITLE_TEMPLATES: Record<string, string> = {
  backRankMate: "Back Rank Checkmate",
  smotheredMate: "Smothered Checkmate",
  hookMate: "Hook Checkmate",
  arabianMate: "Arabian Checkmate",
  anastasiaMate: "Anastasia's Mate",
  bodenMate: "Boden's Mate",
  dovetailMate: "Dovetail Mate",
  fork: "Tactical Fork",
  pin: "Deadly Pin",
  skewer: "Piercing Skewer",
  discoveredAttack: "Discovered Attack",
  doubleCheck: "Double Check",
  deflection: "Deflection Tactic",
  attraction: "King Attraction",
  decoy: "Decoy Sacrifice",
  sacrifice: "Tactical Sacrifice",
  hangingPiece: "Hanging Piece",
  trappedPiece: "Trapped Piece",
  xRayAttack: "X-Ray Attack",
  clearance: "Clearance Sacrifice",
  interference: "Interference Tactic",
  intermezzo: "Zwischenzug",
  zugzwang: "Zugzwang",
  promotion: "Pawn Promotion",
  underPromotion: "Underpromotion",
  advancedPawn: "Advanced Pawn Push",
  exposedKing: "Exposed King Attack",
  kingsideAttack: "Kingside Assault",
  queensideAttack: "Queenside Breakthrough",
  capturingDefender: "Removing the Defender",
  quietMove: "Quiet Winning Move",
  enPassant: "En Passant Tactic",
  castling: "Castling Tactic",
};

function buildPuzzleTitle(
  themes: readonly string[],
  openingTags: readonly string[],
  rating: number,
): string {
  const specific = themes.filter(
    (t) => !GENERIC_THEMES.has(t) && !MATE_THEMES.has(t),
  );
  const mateTheme = themes.find((t) => MATE_THEMES.has(t) && t !== "mate");

  const primary = specific[0];
  if (primary && mateTheme) {
    const base = TITLE_TEMPLATES[primary] ?? formatThemeLabel(primary);
    return `${base} · ${formatThemeLabel(mateTheme)}`;
  }

  if (primary) {
    return TITLE_TEMPLATES[primary] ?? formatThemeLabel(primary);
  }

  if (mateTheme) {
    return formatThemeLabel(mateTheme);
  }

  if (themes.includes("mate")) {
    return "Checkmate Combination";
  }

  if (openingTags.length > 0) {
    const cleanOpening = openingTags[0].replace(/_/g, " ").split(":")[0].trim();
    if (cleanOpening) return `${cleanOpening} Tactic`;
  }

  const phase = themes.find(
    (t) => t === "opening" || t === "middlegame" || t === "endgame",
  );
  if (phase) {
    return `${formatThemeLabel(phase)} Tactic`;
  }

  return `${formatThemeLabel(categorizePuzzleRating(rating))} Tactic`;
}

function parsePuzzleRows(dataset: RawLichessDataset): PuzzleItem[] {
  const items: PuzzleItem[] = [];
  for (const entry of dataset.rows) {
    const r = entry.row;
    const moves = r.Moves.trim().split(/\s+/).filter(Boolean);
    if (moves.length < 2) continue;

    const [setupMove, ...solutionMoves] = moves;
    const themes = Array.isArray(r.Themes) ? r.Themes : [];
    const openingTags = Array.isArray(r.OpeningTags) ? r.OpeningTags : [];

    items.push({
      id: r.PuzzleId,
      title: buildPuzzleTitle(themes, openingTags, r.Rating),
      gameId: r.GameId,
      fen: r.FEN,
      setupMove,
      solutionMoves,
      rating: r.Rating,
      ratingDeviation: r.RatingDeviation,
      popularity: r.Popularity,
      nbPlays: r.NbPlays,
      themes,
      openingTags,
      difficulty: categorizePuzzleRating(r.Rating),
      gameUrl: `https://lichess.org/${r.GameId}`,
    });
  }
  return items;
}

const ALL_PUZZLES: readonly PuzzleItem[] = parsePuzzleRows(
  rawDataset as RawLichessDataset,
);

const PUZZLE_BY_ID = new Map<string, PuzzleItem>(
  ALL_PUZZLES.map((p) => [p.id, p]),
);

export function getAllPuzzles(): readonly PuzzleItem[] {
  return ALL_PUZZLES;
}

export function getPuzzleById(id: string): PuzzleItem | null {
  return PUZZLE_BY_ID.get(id) ?? null;
}

export function getPuzzlesByDifficulty(difficulty: PuzzleDifficulty): PuzzleItem[] {
  return ALL_PUZZLES.filter((p) => p.difficulty === difficulty);
}

export function getPuzzleCountsByDifficulty(): Record<PuzzleDifficulty, number> {
  let beginner = 0;
  let intermediate = 0;
  let advanced = 0;
  for (const p of ALL_PUZZLES) {
    if (p.difficulty === "beginner") beginner += 1;
    else if (p.difficulty === "intermediate") intermediate += 1;
    else advanced += 1;
  }
  return { beginner, intermediate, advanced };
}

/**
 * In Lichess puzzles, `fen` is the position *before* `setupMove`.
 * Therefore, the player solves as the side *opposite* to the FEN's active turn.
 */
export function getPlayerColorForPuzzle(puzzle: PuzzleItem): "white" | "black" {
  const activeTurn = puzzle.fen.split(" ")[1];
  return activeTurn === "w" ? "black" : "white";
}
