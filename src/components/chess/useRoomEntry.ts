"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { http } from "@/lib/http";
import { formatInviteJoinError } from "@/lib/room-invite-error";
import type { RoomRulesPreviewData } from "./MatchRulesPreview";
import type { OnlineRoomState } from "./OnlineChessGame";

const ROOM_ENTRY_TIMEOUT_MS = 10_000;
const ROOM_CODE_PATTERN = /^[A-Z0-9]{6}$/;

export type RoomEntryData =
  | {
      kind: "room";
      room: OnlineRoomState;
      myRole: "host" | "guest" | "spectator";
      myColor: "white" | "black";
    }
  | {
      kind: "preview";
      preview: RoomRulesPreviewData;
    };

export type RoomEntryState =
  | { status: "idle"; data: null; error: null }
  | { status: "loading"; data: null; error: null }
  | { status: "ready"; data: RoomEntryData; error: null }
  | { status: "error"; data: null; error: string };

const IDLE_STATE: RoomEntryState = { status: "idle", data: null, error: null };

export interface UseRoomEntryParams {
  enabled: boolean;
  roomCode: string | null;
  isSessionPending: boolean;
  userId: string | null | undefined;
  activeRoomCode: string | null;
}

/**
 * Single state-machine hook (`idle | loading | ready | error`) for entering a friend room via `?room=CODE`.
 * Uses an AbortController + 10 s deadline + request-id guard so a stale or cancelled run
 * can never leave the UI stuck in `"loading"`.
 */
export function useRoomEntry({
  enabled,
  roomCode,
  isSessionPending,
  userId,
  activeRoomCode,
}: UseRoomEntryParams): RoomEntryState & { retry: () => void; reset: () => void } {
  const [state, setState] = useState<RoomEntryState>(IDLE_STATE);
  const [attempt, setAttempt] = useState(0);
  const requestIdRef = useRef(0);

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  const reset = useCallback(() => {
    requestIdRef.current += 1;
    setState(IDLE_STATE);
  }, []);

  useEffect(() => {
    const requestId = ++requestIdRef.current;

    if (!enabled || isSessionPending || !roomCode || !userId) {
      return () => {
        // Keep state idle when disabled/signed-out/no-code
      };
    }

    if (activeRoomCode === roomCode) {
      return;
    }

    if (!ROOM_CODE_PATTERN.test(roomCode)) {
      const msg = `Invalid invite link: "${roomCode}" is not a valid 6-character room code.`;
      queueMicrotask(() => {
        if (requestId === requestIdRef.current) {
          setState({ status: "error", data: null, error: msg });
        }
      });
      return;
    }

    const controller = new AbortController();

    async function loadRoomOrPreview(targetCode: string) {
      setState({ status: "loading", data: null, error: null });

      try {
        const { data } = await http.get<{
          viewerRole?: string;
          preview?: RoomRulesPreviewData;
        }>(`/api/rooms/${targetCode}/preview`, {
          signal: controller.signal,
          timeoutMs: ROOM_ENTRY_TIMEOUT_MS,
        });

        if (requestId !== requestIdRef.current || controller.signal.aborted) return;

        if (data.viewerRole === "host" || data.viewerRole === "guest") {
          const roomRes = await http.get<{
            room: OnlineRoomState;
            myRole: "host" | "guest" | "spectator";
            myColor: "white" | "black";
          }>(`/api/rooms/${targetCode}`, {
            signal: controller.signal,
            timeoutMs: ROOM_ENTRY_TIMEOUT_MS,
          });

          if (requestId !== requestIdRef.current || controller.signal.aborted) return;

          setState({
            status: "ready",
            data: {
              kind: "room",
              room: roomRes.data.room,
              myRole: roomRes.data.myRole,
              myColor: roomRes.data.myColor,
            },
            error: null,
          });
          return;
        }

        if (data.preview) {
          setState({
            status: "ready",
            data: { kind: "preview", preview: data.preview },
            error: null,
          });
          return;
        }

        setState({
          status: "error",
          data: null,
          error: "Could not load room details. Please try again.",
        });
      } catch (err: unknown) {
        if (requestId !== requestIdRef.current || controller.signal.aborted) return;

        const isTimeout = err instanceof DOMException && err.name === "TimeoutError";
        if (isTimeout) {
          setState({
            status: "error",
            data: null,
            error: "Timed out connecting to room. Please try again.",
          });
          return;
        }

        const axiosErr = err as { response?: { status?: number; data?: { error?: string } } };
        const reason = formatInviteJoinError(
          axiosErr?.response?.status,
          axiosErr?.response?.data?.error,
          targetCode,
        );
        setState({ status: "error", data: null, error: reason });
      }
    }

    void loadRoomOrPreview(roomCode);

    return () => {
      controller.abort();
      if (requestId === requestIdRef.current) {
        setState((prev) => (prev.status === "loading" ? IDLE_STATE : prev));
      }
    };
  }, [enabled, roomCode, isSessionPending, userId, activeRoomCode, attempt]);

  if (!enabled || isSessionPending || !roomCode || !userId) {
    return { ...IDLE_STATE, retry, reset };
  }

  return { ...state, retry, reset };
}
