import { Chess, type Square } from "chess.js";
import { formatSanMovetext, type ResultReasonCode } from "./match-records";

export interface ReplayPosition {
  ply: number;
  fen: string;
  san: string | null;
  from: Square | null;
  to: Square | null;
  flags?: string;
  isCheckmate?: boolean;
  isStalemate?: boolean;
  isDraw?: boolean;
  inCheck?: boolean;
}

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/**
 * Pure builder computing the full ordered list of replay positions from a stored PGN string.
 * Index `0` is always the starting position; each subsequent entry stores `{ ply, fen, san, from, to }`.
 * Run once per match so forward/back/scrubber navigation only updates an integer index.
 */
export function buildReplayPositions(pgn: string | null | undefined): ReplayPosition[] {
  const initial: ReplayPosition = {
    ply: 0,
    fen: START_FEN,
    san: null,
    from: null,
    to: null,
  };

  if (!pgn || typeof pgn !== "string" || !pgn.trim()) {
    return [initial];
  }

  const parsed = new Chess();
  try {
    parsed.loadPgn(pgn);
  } catch {
    return [initial];
  }

  const verboseMoves = parsed.history({ verbose: true });
  const positions: ReplayPosition[] = [initial];
  const board = new Chess();

  for (let i = 0; i < verboseMoves.length; i += 1) {
    const m = verboseMoves[i];
    try {
      const played = board.move(m.san);
      positions.push({
        ply: i + 1,
        fen: board.fen(),
        san: played.san,
        from: played.from,
        to: played.to,
        flags: played.flags,
        isCheckmate: board.isCheckmate(),
        isStalemate: board.isStalemate(),
        isDraw: board.isDraw(),
        inCheck: board.inCheck(),
      });
    } catch {
      break;
    }
  }

  return positions;
}

/**
 * Strips double quotes, brackets, backslashes, and control characters,
 * truncating cleanly to max 50 characters for safe PGN header tags.
 */
export function sanitizePgnHeaderValue(
  raw: string | null | undefined,
  fallback = "?",
): string {
  if (!raw || typeof raw !== "string") return fallback;
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/["\\\[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 50)
    .trim();
  return cleaned || fallback;
}

export function formatPgnResultTag(
  result: "win" | "loss" | "draw",
  playerColor: "white" | "black",
): "1-0" | "0-1" | "1/2-1/2" {
  if (result === "draw") return "1/2-1/2";
  const whiteWon =
    (result === "win" && playerColor === "white") ||
    (result === "loss" && playerColor === "black");
  return whiteWon ? "1-0" : "0-1";
}

function formatPgnDateTag(createdAt: string | Date): string {
  const d = createdAt instanceof Date ? createdAt : new Date(createdAt);
  if (Number.isNaN(d.getTime())) return "????.??.??";
  const yyyy = String(d.getUTCFullYear()).padStart(4, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yyyy}.${mm}.${dd}`;
}

export interface ExportPgnInput {
  pgn: string;
  result: "win" | "loss" | "draw";
  playerColor: "white" | "black";
  opponentType: "local" | "bot" | "friend";
  botDifficulty?: string | null;
  playerName?: string | null;
  player2Name?: string | null;
  createdAt: string | Date;
}

/**
 * Constructs a safe downloadable/copyable PGN document with Seven Tag Roster headers
 * built cleanly client-side from sanitized match metadata.
 */
export function buildExportPgn(input: ExportPgnInput): string {
  const pgnResult = formatPgnResultTag(input.result, input.playerColor);
  const dateTag = formatPgnDateTag(input.createdAt);

  const youLabel = sanitizePgnHeaderValue(input.playerName, "You");
  const defaultOpponent =
    input.opponentType === "bot"
      ? `Base Bot${input.botDifficulty ? ` (${input.botDifficulty})` : ""}`
      : input.opponentType === "friend"
        ? "Friend"
        : "Opponent";
  const oppLabel = sanitizePgnHeaderValue(input.player2Name, defaultOpponent);

  const whiteName = input.playerColor === "white" ? youLabel : oppLabel;
  const blackName = input.playerColor === "black" ? youLabel : oppLabel;

  const chess = new Chess();
  let movetext = input.pgn.trim();
  try {
    chess.loadPgn(movetext);
    const san = chess.history();
    if (san.length > 0) {
      movetext = formatSanMovetext(san);
    }
  } catch {
    // Keep trimmed movetext fallback
  }

  return [
    `[Event "Next-Chess"]`,
    `[Date "${dateTag}"]`,
    `[White "${whiteName}"]`,
    `[Black "${blackName}"]`,
    `[Result "${pgnResult}"]`,
    "",
    `${movetext} ${pgnResult}`.trim(),
  ].join("\n");
}

const REASON_LABELS: Record<ResultReasonCode, string> = {
  checkmate: "Checkmate",
  resignation: "Resignation",
  timeout: "Time out",
  stalemate: "Stalemate",
  threefold_repetition: "Threefold repetition",
  insufficient_material: "Insufficient material",
  fifty_move: "50-move rule",
  draw_agreement: "Draw by agreement",
  abandoned: "Abandoned",
};

export function formatResultReasonLabel(reasonCode: string | null | undefined): string | null {
  if (!reasonCode) return null;
  return REASON_LABELS[reasonCode as ResultReasonCode] ?? null;
}
