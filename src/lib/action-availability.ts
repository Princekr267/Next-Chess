import type { PlayerColor } from "./online-room-rules";

export type ActionMode = "local" | "bot" | "online";

export interface ActionAvailabilityEntry {
  enabled: boolean;
  reason: string | null;
}

export interface SideActionAvailability {
  hint: ActionAvailabilityEntry;
  undo: ActionAvailabilityEntry;
  moves: ActionAvailabilityEntry;
}

export interface ActionAvailabilityRules {
  hintsAllowed: boolean;
  undoAllowed: boolean;
}

export interface GetActionAvailabilityParams {
  mode: ActionMode;
  side: PlayerColor;
  turn: PlayerColor;
  status: "waiting" | "in_progress" | "completed" | "abandoned";
  /** `null` = unlimited, `0` = none remaining, `> 0` = count remaining. */
  hintsLeft: number | null;
  /** `null` = unlimited, `0` = none remaining, `> 0` = count remaining. */
  takebacksLeft: number | null;
  pendingTakeback?: boolean;
  pendingPromotion?: boolean;
  isBotThinking?: boolean;
  isHintLoading?: boolean;
  /** Number of half-moves played on the board. */
  moves: number;
  rules: ActionAvailabilityRules;
}

function turnOwnerLabel(turn: PlayerColor): string {
  return turn === "white" ? "White's turn" : "Black's turn";
}

function hasRemaining(remaining: number | null): boolean {
  return remaining === null || remaining > 0;
}

/**
 * Pure shared action-availability resolver for player strips.
 * Under `mode === "local"` (U2 rules), Hint & Undo are active only on `side`'s turn,
 * Undo rolls back 2 plies to `side`'s previous decision (`moves >= 2` for White, `moves >= 3` for Black),
 * and Moves is always enabled.
 */
export function getActionAvailability(
  params: GetActionAvailabilityParams,
): SideActionAvailability {
  const {
    mode,
    side,
    turn,
    status,
    hintsLeft,
    takebacksLeft,
    pendingTakeback = false,
    pendingPromotion = false,
    isBotThinking = false,
    isHintLoading = false,
    moves,
    rules,
  } = params;

  const isActive = status === "in_progress";
  const isMyTurn = turn === side;

  // ── Moves (always opens move sheet) ────────────────────────────────────────
  const movesAvail: ActionAvailabilityEntry = { enabled: true, reason: null };

  // ── Hint ───────────────────────────────────────────────────────────────────
  let hintAvail: ActionAvailabilityEntry;
  if (status === "waiting") {
    hintAvail = { enabled: false, reason: "Waiting for opponent" };
  } else if (!isActive) {
    hintAvail = { enabled: false, reason: "Game is over" };
  } else if (!rules.hintsAllowed) {
    hintAvail = { enabled: false, reason: "Hints are off in this match" };
  } else if (pendingPromotion) {
    hintAvail = { enabled: false, reason: "Choose promotion piece" };
  } else if (isBotThinking && mode === "bot") {
    hintAvail = { enabled: false, reason: "Bot is thinking" };
  } else if (isHintLoading) {
    hintAvail = { enabled: false, reason: "Thinking…" };
  } else if (!isMyTurn) {
    hintAvail = {
      enabled: false,
      reason: mode === "online" ? "Waiting for opponent" : turnOwnerLabel(turn),
    };
  } else if (!hasRemaining(hintsLeft)) {
    hintAvail = { enabled: false, reason: "No hints left" };
  } else {
    hintAvail = { enabled: true, reason: null };
  }

  // ── Undo / Takeback ────────────────────────────────────────────────────────
  let undoAvail: ActionAvailabilityEntry;
  if (status === "waiting") {
    undoAvail = { enabled: false, reason: "Waiting for opponent" };
  } else if (!isActive) {
    undoAvail = { enabled: false, reason: "Game is over" };
  } else if (!rules.undoAllowed) {
    undoAvail = { enabled: false, reason: "Undo is off in this match" };
  } else if (pendingTakeback) {
    undoAvail = { enabled: false, reason: "Takeback pending" };
  } else if (mode === "local") {
    // U2: only live on your own turn, rolling back 2 plies to your previous decision
    const minPliesForU2 = side === "white" ? 2 : 3;
    if (!isMyTurn) {
      undoAvail = { enabled: false, reason: turnOwnerLabel(turn) };
    } else if (moves < minPliesForU2) {
      undoAvail = { enabled: false, reason: "Nothing to undo" };
    } else if (!hasRemaining(takebacksLeft)) {
      undoAvail = { enabled: false, reason: "No undos left" };
    } else {
      undoAvail = { enabled: true, reason: null };
    }
  } else if (mode === "online") {
    // Online takeback: only right after MY last move (now opponent's turn)
    if (moves === 0) {
      undoAvail = { enabled: false, reason: "Nothing to undo" };
    } else if (isMyTurn) {
      undoAvail = { enabled: false, reason: "Only available right after your move" };
    } else if (!hasRemaining(takebacksLeft)) {
      undoAvail = { enabled: false, reason: "No takebacks left" };
    } else {
      undoAvail = { enabled: true, reason: null };
    }
  } else {
    // Bot U2 rollback (player turn only, >= 2 plies)
    if (!isMyTurn || isBotThinking) {
      undoAvail = { enabled: false, reason: "Wait for bot move" };
    } else if (moves < 2) {
      undoAvail = { enabled: false, reason: "Nothing to undo" };
    } else if (!hasRemaining(takebacksLeft)) {
      undoAvail = { enabled: false, reason: "No undos left" };
    } else {
      undoAvail = { enabled: true, reason: null };
    }
  }

  return {
    hint: hintAvail,
    undo: undoAvail,
    moves: movesAvail,
  };
}
