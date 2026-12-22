"use client";

import { useEffect, useRef } from "react";
import { useInView } from "./useInView";

const ICICLES = [
  { id: 0, x: 46, w: 18, h: 48, grow: false },
  { id: 1, x: 112, w: 24, h: 74, grow: true },
  { id: 2, x: 178, w: 14, h: 38, grow: false },
  { id: 3, x: 268, w: 20, h: 56, grow: false },
  { id: 4, x: 356, w: 14, h: 34, grow: false },
  { id: 5, x: 748, w: 16, h: 42, grow: false },
  { id: 6, x: 836, w: 22, h: 66, grow: true },
  { id: 7, x: 912, w: 14, h: 36, grow: false },
  { id: 8, x: 1032, w: 26, h: 78, grow: true },
  { id: 9, x: 1118, w: 16, h: 44, grow: false },
] as const;

/**
 * Static inline SVG icicles along the top edge of the Frost hero stage.
 * Three marked icicles lengthen subtly with scroll via transform: scaleY()
 * driven by one passive scroll/resize listener active only while visible.
 */
export function FrostHeroIcicles({
  reducedMotion = false,
}: {
  reducedMotion?: boolean;
}) {
  const { ref, inView } = useInView<HTMLDivElement>({ rootMargin: "40px 0px" });
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (reducedMotion || !inView) {
      el.style.setProperty("--icicle-stretch", "1");
      return;
    }

    let rafId: number | null = null;
    const update = () => {
      rafId = null;
      const maxScroll = Math.max(1, window.innerHeight * 1.4);
      const p = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      // Subtle 1.0 -> 1.24 lengthen on the 3 growing icicles only
      el.style.setProperty("--icicle-stretch", (1 + p * 0.24).toFixed(3));
    };
    const schedule = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [inView, reducedMotion]);

  return (
    <div
      ref={(node) => {
        ref.current = node;
        containerRef.current = node;
      }}
      aria-hidden="true"
      className="frost-icicles-bar"
    >
      <svg
        viewBox="0 0 1200 110"
        preserveAspectRatio="xMidYMin slice"
        className="frost-icicles-svg"
        fill="none"
      >
        <path
          d="M0 0 H1200 V10 Q1050 18 900 9 Q600 19 300 10 Q150 18 0 11 Z"
          fill="var(--ice-rime)"
          opacity="0.45"
        />
        {ICICLES.map((ic) => (
          <g
            key={ic.id}
            className={ic.grow ? "frost-icicle-grow" : undefined}
            style={{ transformOrigin: `${ic.x}px 4px` }}
          >
            <polygon
              points={`${ic.x - ic.w / 2},4 ${ic.x + ic.w / 2},4 ${ic.x},${4 + ic.h}`}
              fill="var(--ice-rime)"
              opacity={ic.grow ? "0.62" : "0.46"}
            />
            <polygon
              points={`${ic.x - ic.w * 0.12},4 ${ic.x + ic.w * 0.36},4 ${ic.x},${4 + ic.h}`}
              fill="var(--ice-ink-on-glass)"
              opacity="0.34"
            />
          </g>
        ))}
      </svg>
    </div>
  );
}

/**
 * Ice sheet along the bottom edge of the Frost board band.
 * Hairline cracks draw once when scrolled into view (stroke-dashoffset),
 * accompanied by a slow transform-only specular glint (paused offscreen).
 */
export function FrostIceSheet({
  reducedMotion = false,
}: {
  reducedMotion?: boolean;
}) {
  const { ref, inView, hasEntered } = useInView<HTMLDivElement>({
    rootMargin: "40px 0px",
    threshold: 0.15,
  });
  const cracksDrawn = reducedMotion || hasEntered;
  const paused = reducedMotion || !inView;

  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-cracked={cracksDrawn ? "true" : "false"}
      data-paused={paused ? "true" : "false"}
      className="frost-ice-sheet"
    >
      <span className="frost-ice-glint" />
      <svg
        viewBox="0 0 1200 64"
        preserveAspectRatio="none"
        className="frost-ice-cracks"
        fill="none"
      >
        <path
          d="M90 64 L132 38 L168 44 L214 14 L236 22"
          className="frost-crack-line"
          pathLength={100}
        />
        <path
          d="M168 44 L192 60"
          className="frost-crack-line frost-crack-line--branch"
          pathLength={100}
        />
        <path
          d="M540 0 L562 24 L598 20 L628 48 L674 64"
          className="frost-crack-line"
          pathLength={100}
        />
        <path
          d="M598 20 L616 8"
          className="frost-crack-line frost-crack-line--branch"
          pathLength={100}
        />
        <path
          d="M960 64 L996 34 L1042 42 L1098 12"
          className="frost-crack-line"
          pathLength={100}
        />
      </svg>
    </div>
  );
}
