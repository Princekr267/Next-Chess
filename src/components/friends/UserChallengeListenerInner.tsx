"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Swords, X } from "lucide-react";
import { useSound } from "@/components/audio/AudioProvider";
import { useToast } from "@/components/ui/toast";
import { OverlayToastRegion } from "@/components/ui/OverlayPortal";
import {
  dispatchFriendsSyncEvent,
  useUserChannel,
  type ChallengeEventPayload,
} from "./useUserChannel";

const MAX_ACTIVE_CHALLENGES = 3;

export function UserChallengeListenerInner({ userId }: { userId: string }) {
  const router = useRouter();
  const toast = useToast();
  const { playSound } = useSound();
  const playSoundRef = useRef(playSound);
  useEffect(() => {
    playSoundRef.current = playSound;
  }, [playSound]);
  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  const [challenges, setChallenges] = useState<ChallengeEventPayload[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissChallenge = (roomCode: string) => {
    const t = timersRef.current.get(roomCode);
    if (t) {
      clearTimeout(t);
      timersRef.current.delete(roomCode);
    }
    setChallenges((prev) => prev.filter((c) => c.roomCode !== roomCode));
  };

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
    };
  }, []);

  useUserChannel(userId, {
    onFriendRequest: (data) => {
      playSoundRef.current("friendRequest");
      toastRef.current.info(`${data.fromName} sent you a friend request`, { silent: true });
      dispatchFriendsSyncEvent();
    },
    onFriendAccepted: (data) => {
      toastRef.current.success(`${data.byName} accepted your friend request!`);
      dispatchFriendsSyncEvent();
    },
    onFriendRemoved: () => {
      dispatchFriendsSyncEvent();
    },
    onChallenge: (payload) => {
      const expiresMs = Date.parse(payload.expiresAt);
      const remainingMs = expiresMs - Date.now();
      if (!Number.isFinite(expiresMs) || remainingMs <= 0) return;

      playSoundRef.current("challengeReceived");

      const existingTimer = timersRef.current.get(payload.roomCode);
      if (existingTimer) clearTimeout(existingTimer);

      const timer = setTimeout(() => {
        timersRef.current.delete(payload.roomCode);
        setChallenges((prev) => prev.filter((c) => c.roomCode !== payload.roomCode));
      }, remainingMs);
      timersRef.current.set(payload.roomCode, timer);

      setChallenges((prev) => {
        const filtered = prev.filter((c) => c.roomCode !== payload.roomCode);
        return [...filtered, payload].slice(-MAX_ACTIVE_CHALLENGES);
      });
    },
  });

  if (challenges.length === 0) return null;

  return (
    <OverlayToastRegion
      hasItems={challenges.length > 0}
      ariaLive="polite"
      className="fixed bottom-4 inset-x-3 sm:inset-x-auto sm:right-5 sm:w-96 flex flex-col gap-2.5 pointer-events-none"
    >
      {challenges.map((c) => (
        <div
          key={c.roomCode}
          role="status"
          className="clay-toast-enter motion-reduce:animate-none pointer-events-auto camp-card-canvas p-4 flex flex-col gap-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-[var(--mk-1-b)] text-[var(--mk-1-ink)] flex items-center justify-center shrink-0">
                <Swords className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-black text-gray-950 truncate">
                  {c.fromName} challenges you!
                </p>
                <p className="text-xs font-bold text-gray-700 mt-0.5">
                  Room {c.roomCode} · {c.timeLabel}
                </p>
              </div>
            </div>

            <span
              className={`camp-badge shrink-0 ${
                c.isUnrated ? "camp-badge-orange" : "camp-badge-teal"
              }`}
            >
              {c.isUnrated ? "Unrated" : "Rated"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                dismissChallenge(c.roomCode);
                router.push(`/play?mode=friend&room=${encodeURIComponent(c.roomCode)}`);
              }}
              className="camp-btn camp-btn-teal min-h-[44px] flex-1 !py-2 !px-3 !text-xs font-black"
            >
              <Check className="w-3.5 h-3.5" /> Accept
            </button>
            <button
              type="button"
              onClick={() => dismissChallenge(c.roomCode)}
              className="camp-btn camp-btn-slate min-h-[44px] !py-2 !px-3.5 !text-xs font-bold"
            >
              <X className="w-3.5 h-3.5" /> Decline
            </button>
          </div>
        </div>
      ))}
    </OverlayToastRegion>
  );
}
