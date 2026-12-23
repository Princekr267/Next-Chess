/**
 * Single source of truth for all audio event identifiers and move classification.
 * Only this file decides which sound a chess move or UI event gets.
 */
export type SoundEvent =
  | "move"
  | "capture"
  | "castle"
  | "promote"
  | "check"
  | "checkmate"
  | "stalemate"
  | "draw"
  | "gameStart"
  | "gameWin"
  | "gameLose"
  | "gameDraw"
  | "illegal"
  | "lowTime"
  | "clockTick"
  | "hintUsed"
  | "takebackAccepted"
  | "drawOffer"
  | "resign"
  | "challengeReceived"
  | "friendRequest"
  | "toast"
  | "uiClick"
  | "themeSwitch";

export interface MoveSoundInput {
  flags?: string;
  san?: string;
  captured?: string;
  promotion?: string;
}

export interface GameStateSoundInput {
  isCheckmate?: () => boolean;
  isStalemate?: () => boolean;
  isDraw?: () => boolean;
  inCheck?: () => boolean;
}

export interface MoveMetaSoundInput {
  flags?: string;
  san?: string;
  isCheckmate?: boolean;
  isStalemate?: boolean;
  isDraw?: boolean;
  inCheck?: boolean;
}

/**
 * Classifies a move from pure serializable metadata (shared by live play and replay).
 * Priority: checkmate > stalemate > draw > check > promote > castle > capture > move.
 */
export function soundForMoveMeta(meta: MoveMetaSoundInput): SoundEvent {
  const san = meta.san ?? "";
  const flags = meta.flags ?? "";

  if (meta.isCheckmate || san.includes("#")) return "checkmate";
  if (meta.isStalemate) return "stalemate";
  if (meta.isDraw) return "draw";
  if (meta.inCheck || san.includes("+")) return "check";

  const isPromotion = flags.includes("p") || san.includes("=");
  if (isPromotion) return "promote";

  const isCastle =
    flags.includes("k") ||
    flags.includes("q") ||
    san.startsWith("O-O");
  if (isCastle) return "castle";

  const isCapture =
    flags.includes("c") ||
    flags.includes("e") ||
    san.includes("x");
  if (isCapture) return "capture";

  return "move";
}

/**
 * Determines the `SoundEvent` for a chess.js move and resulting game state.
 */
export function soundForMove(
  move: MoveSoundInput | null | undefined,
  game: GameStateSoundInput | null | undefined,
): SoundEvent {
  if (!move) return "illegal";
  return soundForMoveMeta({
    flags: move.flags,
    san: move.san,
    isCheckmate: game?.isCheckmate?.(),
    isStalemate: game?.isStalemate?.(),
    isDraw: game?.isDraw?.(),
    inCheck: game?.inCheck?.(),
  });
}

export const GAME_END_EVENTS: ReadonlySet<SoundEvent> = new Set<SoundEvent>([
  "checkmate",
  "stalemate",
  "draw",
  "gameWin",
  "gameLose",
  "gameDraw",
  "resign",
]);

export function isGameEndEvent(event: SoundEvent): boolean {
  return GAME_END_EVENTS.has(event);
}
