"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Swords, X } from "lucide-react";
import {
  OnlineMatchConfigFields,
  resolveOnlineTimeControlPayload,
} from "@/components/chess/OnlineMatchConfigFields";
import { ErrorBanner } from "@/components/ui/error-banner";
import { OverlayDialog } from "@/components/ui/OverlayPortal";
import { useToast } from "@/components/ui/toast";
import type { FriendUserSummary } from "@/lib/friends";
import { http } from "@/lib/http";
import {
  DEFAULT_ONLINE_RULES,
  type OnlineMatchRules,
} from "@/lib/online-room-rules";

interface ChallengeFriendModalProps {
  friend: FriendUserSummary;
  onClose: () => void;
}

/**
 * Challenge modal reusing shared time-control, color, and rules controls:
 * creates a room via `POST /api/rooms`, notifies the friend via `POST /api/friends/[id]/challenge`,
 * and navigates to the waiting room.
 */
export function ChallengeFriendModal({ friend, onClose }: ChallengeFriendModalProps) {
  const router = useRouter();
  const toast = useToast();

  const [selectedTimeControl, setSelectedTimeControl] = useState(3); // 5 min default
  const [customMinutes, setCustomMinutes] = useState(15);
  const [customIncrement, setCustomIncrement] = useState(0);
  const [hostColor, setHostColor] = useState<"white" | "black" | "random">("white");
  const [rules, setRules] = useState<OnlineMatchRules>(DEFAULT_ONLINE_RULES);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    if (submitting) return;
    setError(null);

    const tcCheck = resolveOnlineTimeControlPayload(
      selectedTimeControl,
      customMinutes,
      customIncrement,
    );
    if (!tcCheck.ok) {
      setError(tcCheck.error);
      return;
    }

    setSubmitting(true);
    try {
      const roomRes = await http.post<{ room: { code: string } }>("/api/rooms", {
        timeControl: tcCheck.totalSec,
        increment: tcCheck.incSec,
        hostColor,
        rules,
      });

      const roomCode = roomRes.data.room.code;
      const { data: invite } = await http.post<{ delivered?: boolean }>(`/api/friends/${encodeURIComponent(friend.id)}/challenge`, {
        roomCode,
      });

      if (invite.delivered === false) {
        toast.info(`${friend.name} is not online right now`, {
          description: "Your room is ready. Send them the room link instead.",
        });
      } else {
        toast.success(`Challenge sent to ${friend.name}!`, {
          description: "Waiting room is ready.",
        });
      }
      onClose();
      router.push(`/play?mode=friend&room=${encodeURIComponent(roomCode)}`);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      const msg = apiErr.response?.data?.error ?? "Could not send challenge. Please try again.";
      setError(msg);
      toast.error("Challenge failed", { description: msg });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <OverlayDialog
      isOpen
      canClose={!submitting}
      onClose={onClose}
      ariaLabelledBy="challenge-modal-title"
      layoutClassName="open:flex items-center justify-center bg-black/65 p-3 sm:p-4 animate-in fade-in duration-150 motion-reduce:animate-none"
    >
      <div
        className="relative w-full max-w-lg rounded-3xl camp-card-canvas snow-cap snow-cap-dialog frost-corners"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative z-[2] max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4">
        <div className="clay-raised-sm ice-surface ice-dialog-header p-3.5 -m-1 flex items-start justify-between gap-3">
          <div>
            <span className="camp-badge camp-badge-violet mb-1.5">FRIEND DUEL</span>
            <h2 id="challenge-modal-title" className="text-xl font-black text-gray-950">
              Challenge {friend.name}
            </h2>
            <p className="text-xs font-medium text-gray-700">
              Elo {friend.rating} · Configure duel rules and enter the waiting room.
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close challenge modal"
            className="camp-btn camp-btn-white min-h-[44px] min-w-[44px] !p-2 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <OnlineMatchConfigFields
          selectedTimeControl={selectedTimeControl}
          onSelectTimeControl={setSelectedTimeControl}
          customMinutes={customMinutes}
          onCustomMinutesChange={setCustomMinutes}
          customIncrement={customIncrement}
          onCustomIncrementChange={setCustomIncrement}
          hostColor={hostColor}
          onHostColorChange={setHostColor}
          rules={rules}
          onRulesChange={setRules}
        />

        {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSubmit()}
            className="camp-btn camp-btn-ember min-h-[44px] flex-1 !py-3 text-sm font-black disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Creating Room &amp; Sending...
              </>
            ) : (
              <>
                <Swords className="w-4 h-4" /> Send Challenge
              </>
            )}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="camp-btn camp-btn-white min-h-[44px] !py-2.5 !px-4 text-xs font-black"
          >
            Cancel
          </button>
        </div>
        </div>
      </div>
    </OverlayDialog>
  );
}
