"use client";

import React from "react";

export interface ChapterRailItem {
  id: string;
  num: string;
  label: string;
}

interface ChapterRailProps {
  items: readonly ChapterRailItem[];
  activeId?: string;
  className?: string;
}

/**
 * Numbered vertical side rail (01-04) with real keyboard-operable buttons and
 * a scroll-progress fill bar driven purely by CSS `animation-timeline: scroll(root block)`.
 */
export function ChapterRail({ items, activeId, className = "" }: ChapterRailProps) {
  const handleJump = (id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    const reduced =
      document.documentElement.dataset.reduceMotion === "true" ||
      document.documentElement.dataset.reduceEffects === "true" ||
      (typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  };

  return (
    <nav
      aria-label="Page chapters"
      className={`hidden 2xl:flex fixed right-5 top-1/2 -translate-y-1/2 z-10 flex-col items-center gap-3 ${className}`}
    >
      <div
        aria-hidden="true"
        className="relative w-px h-28 bg-[var(--surface-panel-border)] overflow-hidden rounded-full"
      >
        <div className="landing-chapter-rail-fill absolute inset-0 bg-[var(--accent-brand)]" />
      </div>
      <ol className="flex flex-col gap-1.5">
        {items.map((item) => {
          const isCurrent = activeId === item.id;
          return (
            <li key={item.id}>
              <button
                type="button"
                aria-label={`Jump to chapter ${item.num}: ${item.label}`}
                aria-current={isCurrent ? "location" : undefined}
                onClick={() => handleJump(item.id)}
                className={`min-w-[44px] min-h-[44px] px-1.5 inline-flex items-center justify-center rounded-lg text-[11px] font-mono font-black cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] ${
                  isCurrent
                    ? "text-[var(--ink-gold)]"
                    : "text-[var(--ink-dark-muted)] hover:text-[var(--ink-gold)]"
                }`}
              >
                {item.num}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
