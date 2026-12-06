"use client";

import Link from "next/link";
import type { ComponentPropsWithoutRef } from "react";

export type PlayPreloadMode = "bot" | "local" | "friend";

const preloadedModes = new Set<PlayPreloadMode>();

function preloadGameModeChunk(mode: PlayPreloadMode): void {
  if (preloadedModes.has(mode)) return;
  preloadedModes.add(mode);

  if (mode === "bot") {
    void import("@/components/chess/BotChessGame");
  } else if (mode === "local") {
    void import("@/components/CustomChessGame");
  } else {
    void import("@/components/chess/FriendLobby");
  }
}

interface PlayModeLinkProps extends Omit<ComponentPropsWithoutRef<typeof Link>, "href"> {
  href: string;
  mode: PlayPreloadMode;
}

/**
 * Link to `/play?mode=...` that preloads the target mode's heavy game chunk on hover/focus.
 */
export function PlayModeLink({
  href,
  mode,
  onMouseEnter,
  onFocus,
  children,
  ...rest
}: PlayModeLinkProps) {
  const triggerPreload = () => preloadGameModeChunk(mode);

  return (
    <Link
      href={href}
      onMouseEnter={(e) => {
        triggerPreload();
        onMouseEnter?.(e);
      }}
      onFocus={(e) => {
        triggerPreload();
        onFocus?.(e);
      }}
      {...rest}
    >
      {children}
    </Link>
  );
}
