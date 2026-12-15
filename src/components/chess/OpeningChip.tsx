"use client";

import React from "react";
import { BookOpen } from "lucide-react";
import type { OpeningInfo } from "@/lib/openings";

interface OpeningChipProps {
  opening: OpeningInfo | null;
  dark?: boolean;
  className?: string;
}

/**
 * Compact clay pill displaying the current ECO opening name (e.g. `"Sicilian Defense · B20"`).
 */
export function OpeningChip({
  opening,
  dark = false,
  className = "",
}: OpeningChipProps) {
  if (!opening) return null;

  const text = `${opening.name} · ${opening.eco}`;

  if (dark) {
    return (
      <div
        title={text}
        aria-label={`Opening: ${text}`}
        className={`w-full rounded-xl px-3 py-1.5 bg-[var(--surface-well)] border border-[var(--base-dark-border)]/45 text-xs font-bold text-amber-200 flex items-center gap-2 min-w-0 ${className}`}
        style={{
          boxShadow: "inset 1px 1px 4px rgba(0,0,0,0.45), 0 2px 6px rgba(0,0,0,0.2)",
        }}
      >
        <BookOpen className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
        <span className="truncate">{text}</span>
      </div>
    );
  }

  return (
    <div
      title={text}
      aria-label={`Opening: ${text}`}
      className={`camp-badge camp-badge-yellow !text-xs !py-1 !px-3 max-w-full min-w-0 inline-flex items-center gap-1.5 ${className}`}
    >
      <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span className="truncate">{text}</span>
    </div>
  );
}
