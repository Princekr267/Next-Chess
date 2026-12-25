import React from "react";
import type { AvatarData } from "@/lib/avatar";

export type ChessPieceKind = "king" | "queen" | "rook" | "bishop" | "knight" | "pawn";

interface IconProps {
  className?: string;
}

/**
 * Normalizes any stored avatar piece glyph/emoji or label from `src/lib/avatar.ts`
 * into a crisp Staunton SVG silhouette key (avoiding OS emojis).
 */
export function resolveChessPieceKind(piece: string, label?: string): ChessPieceKind | null {
  const normalizedLabel = (label ?? "").trim().toLowerCase();
  switch (piece.trim()) {
    case "♚":
    case "♔":
      return "king";
    case "♛":
    case "♕":
    case "👑":
      return "queen";
    case "♜":
    case "♖":
    case "🏰":
      return "rook";
    case "♝":
    case "♗":
      return "bishop";
    case "♞":
    case "♘":
      return "knight";
    case "♟":
    case "♙":
      return "pawn";
    default:
      break;
  }

  if (normalizedLabel === "king") return "king";
  if (normalizedLabel === "queen") return "queen";
  if (normalizedLabel === "rook") return "rook";
  if (normalizedLabel === "bishop") return "bishop";
  if (normalizedLabel === "knight") return "knight";
  if (normalizedLabel === "pawn") return "pawn";
  return null;
}

export function ChessPieceGlyph({
  kind,
  className = "w-4 h-4",
}: {
  kind: ChessPieceKind;
  className?: string;
}) {
  switch (kind) {
    case "king":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M11 2h2v2.2h2.2v2H13v1.9c1.9.35 3.3 1.75 3.7 3.7l.4 2.1H6.9l.4-2.1c.4-1.95 1.8-3.35 3.7-3.7V6.2H8.8v-2H11V2ZM6.8 15.6h10.4l.8 2.4H6l.8-2.4ZM5.2 19.6h13.6v2.2H5.2v-2.2Z" />
        </svg>
      );
    case "queen":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <circle cx="4.5" cy="7.5" r="1.5" />
          <circle cx="9.2" cy="5.2" r="1.5" />
          <circle cx="14.8" cy="5.2" r="1.5" />
          <circle cx="19.5" cy="7.5" r="1.5" />
          <path d="m4.5 9.2 3.3 4.1 1.6-6.2 2.6 5.1 2.6-5.1 1.6 6.2 3.3-4.1-1.3 7.6H5.8L4.5 9.2ZM6.2 18.2h11.6v1.4H6.2v-1.4ZM5 20.4h14v1.8H5v-1.8Z" />
        </svg>
      );
    case "rook":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M5.5 3.2h3.1v2.6h1.9V3.2h3v2.6h1.9V3.2h3.1v4.7L16.7 9.6v6.5l1.5 2H5.8l1.5-2V9.6L5.5 7.9V3.2ZM5 19.5h14v2.3H5v-2.3Z" />
        </svg>
      );
    case "bishop":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <circle cx="12" cy="3.6" r="1.6" />
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M12 5.8c2.9 2.3 4.5 5 4.5 7.6 0 1.3-.6 2.5-1.6 3.3H9.1c-1-.8-1.6-2-1.6-3.3 0-2.6 1.6-5.3 4.5-7.6Zm-.7 4.4 2.4-2.1 1 1.1-2.4 2.1-1-1.1Z"
          />
          <path d="M7.6 17.6h8.8l.7 1.6H6.9l.7-1.6ZM5.4 20h13.2v2H5.4v-2Z" />
        </svg>
      );
    case "knight":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M16.2 3.2c-1.8-.4-4.2-.2-6.1.9-.6-1-1.6-1.4-2.6-1.2.4 1 .3 1.9-.2 2.7-.8 1.3-1.8 2.3-2.5 3.8-.5 1-.3 2 .5 2.6.9.7 2.2.8 3.3.3l1.3-.6c.2.9-.1 2-.9 2.8l-1.9 2v2h11.3v-2.2c0-2.1-.6-4-1.5-5.6-.8-1.4-1.2-3.1-.7-5 .3-1 .9-1.9 0-2.5Zm-6 4.8a.95.95 0 1 1 0 1.9.95.95 0 0 1 0-1.9ZM5.2 19.8h13.6V22H5.2v-2.2Z" />
        </svg>
      );
    case "pawn":
    default:
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <circle cx="12" cy="6.2" r="3.2" />
          <path d="M8.8 10.6h6.4c.7 0 1.2.5 1.2 1.1s-.5 1.1-1.2 1.1H14.5l1.6 4.6H7.9l1.6-4.6H8.8c-.7 0-1.2-.5-1.2-1.1s.5-1.1 1.2-1.1ZM5.8 19.2h12.4v2.6H5.8v-2.6Z" />
        </svg>
      );
  }
}

/** Play link icon: solid carved chess knight. */
export function NavPlayIcon({ className = "w-4 h-4" }: IconProps) {
  return <ChessPieceGlyph kind="knight" className={className} />;
}

/** Friends link icon: pair of chess pawns. */
export function NavFriendsIcon({ className = "w-4 h-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <circle cx="9" cy="7.2" r="2.6" />
      <path d="M5.4 17.8 6.8 12h4.4l1.4 5.8v1.8H5.4v-1.8ZM4.4 19.8h9.2V21.5H4.4v-1.7Z" />
      <circle cx="16.2" cy="8.8" r="2.1" opacity="0.82" />
      <path
        d="M14.1 12.6h4.2l1.2 4.8v1.4h-5.8l.4-6.2Z"
        opacity="0.82"
      />
      <rect x="14.2" y="19.6" width="6.2" height="1.8" rx="0.4" opacity="0.82" />
    </svg>
  );
}

/** History link icon: classic analog chess clock with twin plungers. */
export function NavPuzzleIcon({ className = "w-4 h-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M9.6 4.9a2.4 2.4 0 1 1 4.8 0c0 .5-.15.95-.4 1.35h4.2A1.8 1.8 0 0 1 20 8.05v3.7a2.4 2.4 0 1 0 0 4.5v3.7a1.8 1.8 0 0 1-1.8 1.8h-3.7a2.4 2.4 0 1 0-4.5 0H5.8A1.8 1.8 0 0 1 4 19.95v-4.2a2.4 2.4 0 1 1 0-3.9v-3.8a1.8 1.8 0 0 1 1.8-1.8H10a2.5 2.5 0 0 1-.4-1.35Z" />
    </svg>
  );
}

export function NavClockIcon({ className = "w-4 h-4" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <rect x="5" y="4" width="4.4" height="2" rx="1" />
      <rect x="14.6" y="4" width="4.4" height="2" rx="1" />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M5 7h14a3 3 0 0 1 3 3v8.5a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V10a3 3 0 0 1 3-3Zm7 2.8a4.7 4.7 0 1 0 0 9.4 4.7 4.7 0 0 0 0-9.4Zm-.9 1.9v3.1l2.4 1.5.9-1.4-1.6-1v-2.2h-1.7Z"
      />
    </svg>
  );
}

/** Theme picker icon: miniature carved 2x2 chessboard swatch using live theme CSS variables. */
export function NavBoardSwatchIcon({ className = "w-5 h-5" }: IconProps) {
  return (
    <span
      aria-hidden="true"
      className={`${className} rounded-[6px] overflow-hidden grid grid-cols-2 grid-rows-2 border border-[var(--ink-light)]/45 shadow-inner`}
    >
      <span className="bg-[var(--ink-gold)]" />
      <span className="bg-[var(--board-sq-dark)]" />
      <span className="bg-[var(--board-sq-dark)]" />
      <span className="bg-[var(--accent-brand)]" />
    </span>
  );
}

/** Sound toggle icon: solid acoustic horn with rounded sound arcs or mute slash. */
export function NavSoundIcon({
  muted = false,
  className = "w-[18px] h-[18px]",
}: {
  muted?: boolean;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M4.2 9.2h3.4l4.7-4.1c.7-.6 1.7-.1 1.7.8v12.2c0 .9-1 1.4-1.7.8l-4.7-4.1H4.2a1.6 1.6 0 0 1-1.6-1.6v-2.4a1.6 1.6 0 0 1 1.6-1.6Z" />
      {muted ? (
        <path
          d="M16.5 9.2 21 13.8m0-4.6-4.5 4.6"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          fill="none"
        />
      ) : (
        <>
          <path
            d="M16.6 9.1a4 4 0 0 1 0 5.8"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M19.2 6.6a7.5 7.5 0 0 1 0 10.8"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            fill="none"
            opacity="0.72"
          />
        </>
      )}
    </svg>
  );
}

/** Doorway enter icon for Sign in. */
export function NavSignInIcon({ className = "w-[18px] h-[18px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M13 3.5h5.2A2.3 2.3 0 0 1 20.5 5.8v12.4a2.3 2.3 0 0 1-2.3 2.3H13a1.1 1.1 0 0 1 0-2.2h5.2a.1.1 0 0 0 .1-.1V5.8a.1.1 0 0 0-.1-.1H13a1.1 1.1 0 1 1 0-2.2Z" />
      <path d="M4 10.8h7.1L9 8.7a1.15 1.15 0 1 1 1.6-1.6l4 4a1.2 1.2 0 0 1 0 1.8l-4 4A1.15 1.15 0 1 1 9 15.3l2.1-2.1H4a1.2 1.2 0 1 1 0-2.4Z" />
    </svg>
  );
}

/** Doorway exit icon for Sign out. */
export function NavSignOutIcon({ className = "w-[18px] h-[18px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M11 3.5H5.8a2.3 2.3 0 0 0-2.3 2.3v12.4a2.3 2.3 0 0 0 2.3 2.3H11a1.1 1.1 0 1 0 0-2.2H5.8a.1.1 0 0 1-.1-.1V5.8a.1.1 0 0 1 .1-.1H11a1.1 1.1 0 1 0 0-2.2Z" />
      <path d="M9.8 10.8h7.1L14.8 8.7a1.15 1.15 0 1 1 1.6-1.6l4 4a1.2 1.2 0 0 1 0 1.8l-4 4a1.15 1.15 0 1 1-1.6-1.6l2.1-2.1H9.8a1.2 1.2 0 1 1 0-2.4Z" />
    </svg>
  );
}

/** Bold rounded menu / close icons matching the carved nav aesthetic. */
export function NavMenuIcon({ open = false, className = "w-4 h-4" }: { open?: boolean; className?: string }) {
  if (open) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" className={className} aria-hidden="true">
        <path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.7" strokeLinecap="round" className={className} aria-hidden="true">
      <path d="M4.5 7.5h15M4.5 12h15M4.5 16.5h10" />
    </svg>
  );
}

/**
 * Renders the user's real avatar (carved chess piece silhouette when a piece is
 * selected in `/profile`, otherwise their bold initial) inside a clay medallion.
 */
export function NavAvatarMedallion({
  avatar,
  className = "w-full h-full",
}: {
  avatar: AvatarData;
  className?: string;
}) {
  const kind = resolveChessPieceKind(avatar.piece, avatar.label);
  return (
    <span
      className={`${className} rounded-full flex items-center justify-center font-black leading-none select-none`}
      data-avatar-piece={kind ?? "initial"}
      style={{
        backgroundColor: avatar.bg,
        color: avatar.textColor,
      }}
      aria-hidden="true"
    >
      {kind ? (
        <ChessPieceGlyph kind={kind} className="w-[18px] h-[18px]" />
      ) : (
        <span className="text-[13px] font-black">{avatar.piece}</span>
      )}
    </span>
  );
}
