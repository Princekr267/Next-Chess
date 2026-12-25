"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, RotateCcw } from "lucide-react";
import type { Chess, Square } from "chess.js";
import type { StockfishEngine } from "@/lib/engine/StockfishEngine";
import { useSound } from "@/components/audio/AudioProvider";
import {
  fenToBoardMap,
  INITIAL_BOARD_MAP,
  INITIAL_SQUARES,
  isLightSquare,
  PIECE_GLYPHS,
  PIECE_NAMES,
  type PieceCode,
} from "@/lib/landing-board";

interface LandingBoardProps {
  /** Theme-scoped optional class name for framing & surface customization. */
  className?: string;
  /** Accessible label for the interactive board. */
  ariaLabel?: string;
}

/**
 * Playable hero chessboard (LCP-safe SSR snapshot -> lazy `chess.js` + `StockfishEngine`).
 * - Renders an instant pure HTML/CSS 8x8 board at identical `aspect-square` (zero CLS).
 * - Upgrades smoothly on first intent (hover, focus, touch, click).
 * - Keyboard-playable: every square is a real `<button>` with `aria-label`.
 * - Reuses `@/lib/engine/StockfishEngine` (no copied engine code).
 * - Graceful error fallback if engine/chunk fails to load.
 */
export function LandingBoard({
  className = "",
  ariaLabel = "Interactive hero chess board. Make a move as White against the browser bot.",
}: LandingBoardProps) {
  const { playMoveSound, playSound } = useSound();
  const [boardMap, setBoardMap] = useState<Readonly<Record<string, PieceCode>>>(INITIAL_BOARD_MAP);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [legalTargets, setLegalTargets] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [status, setStatus] = useState<"idle" | "ready" | "thinking" | "over" | "error">("idle");
  const [statusText, setStatusText] = useState("Tap a white piece to play");
  const [moveCount, setMoveCount] = useState(0);

  const gameRef = useRef<Chess | null>(null);
  const engineRef = useRef<StockfishEngine | null>(null);
  const loadPromiseRef = useRef<Promise<Chess | null> | null>(null);
  const mountedRef = useRef(true);
  const botBusyRef = useRef(false);
  const botTimerRef = useRef<number | null>(null);
  const gameEpochRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      gameEpochRef.current += 1;
      if (botTimerRef.current !== null) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, []);

  const ensureLoaded = useCallback(async (): Promise<Chess | null> => {
    if (gameRef.current) return gameRef.current;
    if (loadPromiseRef.current) return loadPromiseRef.current;

    loadPromiseRef.current = (async () => {
      try {
        const [{ Chess: ChessCtor }] = await Promise.all([import("chess.js")]);
        if (!mountedRef.current) return null;
        const game = new ChessCtor();
        gameRef.current = game;
        setStatus("ready");
        setStatusText("Your turn (White)");

        // Warm up Stockfish lazily in parallel without blocking the first player move
        void import("@/lib/engine/StockfishEngine")
          .then(async ({ StockfishEngine: EngineCtor }) => {
            if (!mountedRef.current || engineRef.current) return;
            const engine = new EngineCtor();
            engineRef.current = engine;
            await engine.init();
          })
          .catch(() => {
            // Gracefully degrade to two-sided local moves if Stockfish fails
          });

        return game;
      } catch {
        if (mountedRef.current) {
          setStatus("error");
          setStatusText("Board preview unavailable — jump into a full game.");
        }
        return null;
      }
    })();

    return loadPromiseRef.current;
  }, []);

  const triggerBotReply = useCallback(
    async (game: Chess) => {
      if (botBusyRef.current || game.isGameOver()) return;
      const epoch = gameEpochRef.current;
      botBusyRef.current = true;
      setStatus("thinking");
      setStatusText("Bot is thinking…");

      try {
        let moveUci: { from: string; to: string; promotion?: string } | null = null;
        const engine = engineRef.current;
        if (engine) {
          try {
            const res = await engine.getBestMove(game.fen(), { difficulty: "easy" });
            if (res.move) moveUci = res.move;
          } catch {
            moveUci = null;
          }
        }

        if (!mountedRef.current || epoch !== gameEpochRef.current) return;

        // Instant deterministic fallback move if Stockfish is still warming up or blocked
        if (!moveUci) {
          const legal = game.moves({ verbose: true });
          const pick = legal[0];
          if (pick) {
            moveUci = { from: pick.from, to: pick.to, promotion: pick.promotion };
          }
        }

        await new Promise<void>((resolve) => {
          botTimerRef.current = window.setTimeout(() => {
            botTimerRef.current = null;
            resolve();
          }, 260);
        });
        if (!mountedRef.current || epoch !== gameEpochRef.current || !moveUci) return;

        const applied = game.move({
          from: moveUci.from,
          to: moveUci.to,
          promotion: moveUci.promotion ?? "q",
        });
        if (applied) {
          playMoveSound(applied, game);
          setBoardMap(fenToBoardMap(game.fen()));
          setLastMove({ from: applied.from, to: applied.to });
          setMoveCount(game.history().length);

          if (game.isGameOver()) {
            setStatus("over");
            setStatusText(game.isCheckmate() ? "Checkmate! Start a full game." : "Game drawn.");
          } else {
            setStatus("ready");
            setStatusText(`Bot played ${applied.san}. Your turn.`);
          }
        }
      } catch {
        if (mountedRef.current) {
          setStatus("ready");
          setStatusText("Your turn (White)");
        }
      } finally {
        if (epoch === gameEpochRef.current) {
          botBusyRef.current = false;
        }
      }
    },
    [playMoveSound],
  );

  const handleSquarePress = useCallback(
    async (square: string) => {
      if (botBusyRef.current) return;
      const game = await ensureLoaded();
      if (!game || game.isGameOver() || game.turn() !== "w") return;

      if (selectedSquare && selectedSquare !== square) {
        try {
          const move = game.move({
            from: selectedSquare as Square,
            to: square as Square,
            promotion: "q",
          });
          if (move) {
            playMoveSound(move, game);
            setBoardMap(fenToBoardMap(game.fen()));
            setLastMove({ from: move.from, to: move.to });
            setSelectedSquare(null);
            setLegalTargets([]);
            setMoveCount(game.history().length);

            if (game.isGameOver()) {
              setStatus("over");
              setStatusText(game.isCheckmate() ? "Checkmate! You won." : "Game drawn.");
              return;
            }
            void triggerBotReply(game);
            return;
          }
        } catch {
          // Not a legal move — fall through to selection below
        }
      }

      const piece = game.get(square as Square);
      if (piece && piece.color === "w") {
        setSelectedSquare(square);
        const legal = game.moves({ square: square as Square, verbose: true });
        setLegalTargets(legal.map((m) => m.to));
        setStatusText(`Selected ${square}. Choose a target square.`);
      } else {
        if (selectedSquare) {
          playSound("illegal");
        }
        setSelectedSquare(null);
        setLegalTargets([]);
      }
    },
    [ensureLoaded, playMoveSound, playSound, selectedSquare, triggerBotReply],
  );

  const handleReset = useCallback(() => {
    const game = gameRef.current;
    if (!game) return;
    gameEpochRef.current += 1;
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
    engineRef.current?.stop();
    botBusyRef.current = false;
    game.reset();
    setBoardMap(INITIAL_BOARD_MAP);
    setSelectedSquare(null);
    setLegalTargets([]);
    setLastMove(null);
    setMoveCount(0);
    setStatus("ready");
    setStatusText("Board reset. Your turn (White).");
  }, []);

  const handleIntent = () => {
    if (status === "idle") {
      void ensureLoaded();
    }
  };

  return (
    <div
      className={`w-full max-w-[min(92vw,420px)] mx-auto flex flex-col gap-3 ${className}`}
      onMouseEnter={handleIntent}
      onFocus={handleIntent}
      onTouchStart={handleIntent}
    >
      {/* Reserved aspect-square tray prevents any CLS during lazy upgrade */}
      <div
        className="relative w-full aspect-square rounded-2xl p-2.5 sm:p-3 border border-[var(--board-frame-border)]"
        style={{
          backgroundColor: "var(--board-tray-bg)",
          boxShadow: "var(--clay-shadow-board)",
        }}
      >
        <div
          role="group"
          aria-label={ariaLabel}
          className="w-full h-full grid grid-cols-8 grid-rows-8 rounded-lg overflow-hidden border border-[var(--board-grid-border)]"
        >
          {INITIAL_SQUARES.map((square) => {
            const piece = boardMap[square];
            const light = isLightSquare(square);
            const isSelected = selectedSquare === square;
            const isLast = lastMove?.from === square || lastMove?.to === square;
            const isLegal = legalTargets.includes(square);
            const pieceDesc = piece ? `, ${PIECE_NAMES[piece]}` : "";
            const targetDesc = isLegal ? ", legal move" : "";

            return (
              <button
                key={square}
                type="button"
                aria-label={`${square}${pieceDesc}${targetDesc}`}
                aria-pressed={isSelected}
                onClick={() => void handleSquarePress(square)}
                className="relative flex items-center justify-center p-0 border-0 cursor-pointer focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-offset-[-2px]"
                style={{
                  backgroundColor: light ? "var(--board-sq-light)" : "var(--board-sq-dark)",
                }}
              >
                {isLast && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      backgroundColor: "var(--board-last-move)",
                      boxShadow: "var(--board-last-move-ring)",
                    }}
                  />
                )}
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      backgroundColor: "var(--board-selected)",
                      boxShadow: "var(--board-selected-ring)",
                    }}
                  />
                )}
                {isLegal && !piece && (
                  <span
                    aria-hidden="true"
                    className="absolute w-3 h-3 rounded-full pointer-events-none"
                    style={{ background: "var(--board-legal-dot)" }}
                  />
                )}
                {isLegal && piece && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0.5 rounded-full pointer-events-none border-2 border-[var(--accent-brand)]"
                  />
                )}
                {piece && (
                  <span
                    aria-hidden="true"
                    className={`relative text-[clamp(20px,6.2vw,34px)] leading-none select-none ${
                      piece.startsWith("w")
                        ? "text-[var(--piece-ink-light,var(--surface-canvas-top))]"
                        : "text-[var(--piece-ink-dark,var(--ink-dark))]"
                    }`}
                    style={{
                      filter: "var(--piece-filter)",
                      WebkitTextStroke: piece.startsWith("w")
                        ? "1.1px rgba(var(--shadow-hue), 0.85)"
                        : "1.4px rgba(245, 228, 176, 0.85)",
                      paintOrder: "stroke fill",
                      textShadow: piece.startsWith("w")
                        ? "0 1px 2px rgba(var(--shadow-hue), 0.72)"
                        : "0 0 2px rgba(245, 228, 176, 0.42)",
                    }}
                  >
                    {PIECE_GLYPHS[piece]}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Status ribbon + Tap-to-play / Reset / Play full game CTA */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <p
          role="status"
          aria-live="polite"
          className="text-xs font-bold text-[var(--ink-dark-muted)] min-h-[20px]"
        >
          {status === "idle" ? "Tap to play — move a white piece" : statusText}
        </p>
        <div className="flex items-center gap-2">
          {moveCount > 0 && (
            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset demo board"
              className="camp-btn camp-btn-slate min-h-[44px] !py-1.5 !px-3 !text-xs font-black inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
          <Link
            href="/play?mode=bot"
            className="camp-btn camp-btn-yellow min-h-[44px] !py-1.5 !px-3.5 !text-xs font-black inline-flex items-center gap-1.5"
          >
            <span>Play full game</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
