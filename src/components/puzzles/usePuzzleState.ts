"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { http } from "@/lib/http";
import { useToast } from "@/components/ui/toast";
import { computeNextPuzzleRating } from "@/lib/puzzles/recommender";
import { getPuzzleById } from "@/lib/puzzles/catalog";
import {
  applyPuzzleProgressToState,
  createEmptyPuzzleState,
  getInitialRatingForDifficulty,
  getRatingForMode,
  loadGuestPuzzleState,
  loadPreferredDifficulty,
  loadPreferredMode,
  saveGuestPuzzleState,
  savePreferredDifficulty,
  savePreferredMode,
} from "@/lib/puzzles/storage";
import type {
  PuzzleDifficulty,
  PuzzleSolvingMode,
  UserPuzzleState,
} from "@/lib/puzzles/types";

export function usePuzzleState() {
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const isSignedIn = Boolean(session?.user);
  const toast = useToast();
  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  const [state, setState] = useState<UserPuzzleState>(() => createEmptyPuzzleState());
  const [loading, setLoading] = useState(true);
  const [preferredDifficulty, setPreferredDifficultyState] =
    useState<PuzzleDifficulty>("beginner");
  const [preferredMode, setPreferredModeState] =
    useState<PuzzleSolvingMode>("coach");

  useEffect(() => {
    if (sessionPending) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      // Read after mount, so the server and the browser draw the same first page.
      setPreferredDifficultyState(loadPreferredDifficulty());
      setPreferredModeState(loadPreferredMode());
      if (isSignedIn) {
        try {
          const { data } = await http.get<UserPuzzleState>("/api/puzzles/state");
          if (!cancelled) {
            setState(data);
            setLoading(false);
          }
          return;
        } catch {
          // Show what this browser remembers, and say that it is not the account's.
          if (!cancelled) {
            toastRef.current.error("Could not load your puzzle progress", {
              description: "Reload the page to try again.",
            });
          }
        }
      }
      if (!cancelled) {
        setState(loadGuestPuzzleState());
        setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [isSignedIn, sessionPending]);

  const setPreferredDifficulty = useCallback(
    (difficulty: PuzzleDifficulty) => {
      setPreferredDifficultyState(difficulty);
      savePreferredDifficulty(difficulty);
      setState((prev) => {
        if (Object.keys(prev.progressById).length === 0) {
          const start = getInitialRatingForDifficulty(difficulty);
          const next: UserPuzzleState = {
            ...prev,
            puzzleRating: start,
            independentRating: start,
            coachRating: start,
          };
          if (!isSignedIn) {
            saveGuestPuzzleState(next);
          }
          return next;
        }
        return prev;
      });
    },
    [isSignedIn],
  );

  const setPreferredMode = useCallback((mode: PuzzleSolvingMode) => {
    setPreferredModeState(mode);
    savePreferredMode(mode);
  }, []);

  const toggleSave = useCallback(
    async (puzzleId: string) => {
      const currentlySaved = state.savedIds.includes(puzzleId);
      const nextSaved = !currentlySaved;

      setState((prev) => {
        const savedIds = nextSaved
          ? [puzzleId, ...prev.savedIds.filter((id) => id !== puzzleId)]
          : prev.savedIds.filter((id) => id !== puzzleId);
        const next = { ...prev, savedIds };
        if (!isSignedIn) {
          saveGuestPuzzleState(next);
        }
        return next;
      });

      if (isSignedIn) {
        try {
          await http.post<{ puzzleId: string; saved: boolean }>(
            "/api/puzzles/saved",
            { puzzleId, saved: nextSaved },
          );
        } catch {
          setState((prev) => {
            const savedIds = currentlySaved
              ? [puzzleId, ...prev.savedIds.filter((id) => id !== puzzleId)]
              : prev.savedIds.filter((id) => id !== puzzleId);
            return { ...prev, savedIds };
          });
        }
      }
    },
    [isSignedIn, state.savedIds],
  );

  const recordOutcome = useCallback(
    async (
      puzzleId: string,
      outcome: "solved_clean" | "solved_retry" | "failed",
      options?: {
        mode?: PuzzleSolvingMode;
        hintsUsed?: number;
        timeTakenMs?: number | null;
      },
    ): Promise<UserPuzzleState | null> => {
      const puzzle = getPuzzleById(puzzleId);
      if (!puzzle) return null;

      const mode = options?.mode ?? preferredMode;
      const hintsUsed = options?.hintsUsed ?? 0;
      const timeTakenMs = options?.timeTakenMs ?? null;

      if (isSignedIn) {
        try {
          const { data } = await http.post<UserPuzzleState>("/api/puzzles/progress", {
            puzzleId,
            outcome,
            mode,
            hintsUsed,
            timeTakenMs,
          });
          setState(data);
          return data;
        } catch {
          toastRef.current.error("Your result was not saved", {
            description: "Check your connection, then solve the puzzle again.",
          });
          return null;
        }
      }

      // Read from storage, so a result from another tab is not overwritten.
      const prev = loadGuestPuzzleState();
      const currentSolvedCount =
        mode === "independent" ? prev.independentSolvedCount : prev.coachSolvedCount;
      const updated = applyPuzzleProgressToState(prev, {
        puzzleId,
        themes: puzzle.themes,
        mode,
        status: outcome === "failed" ? "failed" : "solved",
        nextRating: computeNextPuzzleRating({
          currentRating: getRatingForMode(prev, mode),
          puzzleRating: puzzle.rating,
          outcome,
          solvedCount: currentSolvedCount,
        }),
        cleanSolve: outcome === "solved_clean",
        hintsUsed,
        timeTakenMs,
      });
      saveGuestPuzzleState(updated);
      setState(updated);
      return updated;
    },
    [isSignedIn, preferredMode],
  );

  return {
    state,
    loading,
    isSignedIn,
    preferredDifficulty,
    setPreferredDifficulty,
    preferredMode,
    setPreferredMode,
    toggleSave,
    recordOutcome,
  };
}
