"use client";

import { useEffect, useState } from "react";
import { http } from "@/lib/http";

/** The signed-in player's saved match for a finished online game, or null until it is known. */
export function useRoomMatchId(roomCode: string, wanted: boolean): number | null {
  const [found, setFound] = useState<{ roomCode: string; id: number } | null>(null);

  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;
    http
      .get<{ matches?: Array<{ id: number }> }>(`/api/matches?roomCode=${encodeURIComponent(roomCode)}`)
      .then(({ data }) => {
        const id = data.matches?.[0]?.id;
        if (!cancelled && id) setFound({ roomCode, id });
      })
      .catch(() => {
        // The coach panel then says the game is not saved.
      });
    return () => {
      cancelled = true;
    };
  }, [roomCode, wanted]);

  return found?.roomCode === roomCode ? found.id : null;
}
