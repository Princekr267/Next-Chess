import type { CSSProperties } from "react";

interface DrawLineProps {
  d: string;
  viewBox?: string;
  length?: number;
  className?: string;
}

/**
 * Inline SVG rule whose stroke draws itself smoothly on a CSS `view()` scroll timeline.
 * Renders complete and static under reduced motion / reduceEffects.
 */
export function DrawLine({
  d,
  viewBox = "0 0 400 20",
  length = 400,
  className = "",
}: DrawLineProps) {
  return (
    <svg
      viewBox={viewBox}
      preserveAspectRatio="none"
      aria-hidden="true"
      className={`block w-full overflow-visible ${className}`}
    >
      <path
        d={d}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={length}
        className="landing-draw-path"
        style={{ "--draw-length": length } as CSSProperties}
      />
    </svg>
  );
}
