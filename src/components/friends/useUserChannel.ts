"use client";

import { useEffect, useRef, useState } from "react";
import { getPusherClient } from "@/lib/pusher-client";

export interface FriendRequestEventPayload {
  fromUserId: string;
  fromName: string;
}

export interface FriendAcceptedEventPayload {
  byUserId: string;
  byName: string;
}

export interface FriendRemovedEventPayload {
  byUserId: string;
}

export interface ChallengeEventPayload {
  fromUserId: string;
  fromName: string;
  roomCode: string;
  timeLabel: string;
  isUnrated: boolean;
  expiresAt: string;
}

export interface UserChannelHandlers {
  onFriendRequest?: (payload: FriendRequestEventPayload) => void;
  onFriendAccepted?: (payload: FriendAcceptedEventPayload) => void;
  onFriendRemoved?: (payload: FriendRemovedEventPayload) => void;
  onChallenge?: (payload: ChallengeEventPayload) => void;
}

export const FRIENDS_SYNC_EVENT = "next-chess:friends-sync";

export function dispatchFriendsSyncEvent(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(FRIENDS_SYNC_EVENT));
  }
}

/**
 * Subscribes to `private-user-<userId>` only when `userId` is non-null and Pusher
 * is configured. Gracefully reports `isRealtimeConnected = false` for HTTP polling fallback,
 * and cleans up on sign-out or unmount.
 */
export function useUserChannel(
  userId: string | null | undefined,
  handlers: UserChannelHandlers,
): { isRealtimeConnected: boolean } {
  const [isRealtimeConnected, setIsRealtimeConnected] = useState(false);
  const handlersRef = useRef(handlers);

  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  useEffect(() => {
    if (!userId) {
      queueMicrotask(() => setIsRealtimeConnected(false));
      return;
    }

    const pusher = getPusherClient();
    if (!pusher) {
      queueMicrotask(() => setIsRealtimeConnected(false));
      return;
    }

    const channelName = `private-user-${userId}`;
    const channel = pusher.subscribe(channelName);

    const onSubscribed = () => setIsRealtimeConnected(true);
    const onSubError = () => setIsRealtimeConnected(false);
    const onRequest = (data: FriendRequestEventPayload) =>
      handlersRef.current.onFriendRequest?.(data);
    const onAccepted = (data: FriendAcceptedEventPayload) =>
      handlersRef.current.onFriendAccepted?.(data);
    const onRemoved = (data: FriendRemovedEventPayload) =>
      handlersRef.current.onFriendRemoved?.(data);
    const onChallenge = (data: ChallengeEventPayload) =>
      handlersRef.current.onChallenge?.(data);

    channel.bind("pusher:subscription_succeeded", onSubscribed);
    channel.bind("pusher:subscription_error", onSubError);
    channel.bind("friend-request", onRequest);
    channel.bind("friend-accepted", onAccepted);
    channel.bind("friend-removed", onRemoved);
    channel.bind("challenge", onChallenge);

    return () => {
      channel.unbind_all();
      pusher.unsubscribe(channelName);
      setIsRealtimeConnected(false);
    };
  }, [userId]);

  return { isRealtimeConnected };
}
