import React from "react";

export interface ChapterRailItem {
  id: string;
  num: string;
  label: string;
}

interface ChapterRailProps {
  items: readonly ChapterRailItem[];
  className?: string;
}

/**
 * Numbered vertical side rail (01-04) with a scroll-progress fill bar driven purely
 * by CSS `animation-timeline: scroll(root block)` (zero JS scroll listeners).
 */
export function ChapterRail({ items, className = "" }: ChapterRailProps) {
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
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              aria-label={`Jump to chapter ${item.num}: ${item.label}`}
              className="min-w-[44px] min-h-[36px] px-1.5 inline-flex items-center justify-center rounded-lg text-[11px] font-mono font-black text-[var(--ink-dark-muted)] hover:text-[var(--ink-gold)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)]"
            >
              {item.num}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
