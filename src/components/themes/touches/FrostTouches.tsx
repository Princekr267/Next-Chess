"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { IcicleFringeArt, LoneIcicleArt } from "@/components/themes/frost/IcicleFringeArt";
import { createIcicleFringe } from "@/lib/themes/frost/icicles";
import { useInView } from "./useInView";

const EAVE = { width: 2560, height: 132 } as const;
const EAVE_FRINGE = createIcicleFringe({
  width: EAVE.width,
  seed: 20,
  ledge: 17,
  maxLength: 104,
  // The nav hangs here, with the headline just below it.
  calm: [EAVE.width / 2, 320],
});
/** Room for one growing icicle and its shadow. */
const LONE = { width: 64, height: 160 } as const;
/** The three longest icicles lengthen as the page scrolls, and drip. */
const GROWING = new Set(
  EAVE_FRINGE.icicles
    .map((ice, i) => ({ i, length: ice.length, side: Math.abs(ice.x - EAVE.width / 2) }))
    .filter(({ side }) => side > 380 && side < 900)
    .sort((p, q) => q.length - p.length)
    .slice(0, 3)
    .map(({ i }) => i),
);

/**
 * Glass icicles under a snowy eave along the top edge of the Frost hero stage.
 * Three of the icicles lengthen subtly with scroll via transform: scaleY()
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
    const growing = el.querySelectorAll<HTMLElement>(".frost-icicle-grow");
    // Set on the three themselves: a variable on the eave would restyle every icicle.
    const stretch = (scale: number) => {
      for (const ice of growing) ice.style.transform = `scaleY(${scale.toFixed(3)})`;
    };
    if (reducedMotion || !inView) {
      stretch(1);
      return;
    }

    let rafId: number | null = null;
    const update = () => {
      rafId = null;
      const maxScroll = Math.max(1, window.innerHeight * 1.4);
      const p = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      // Subtle 1.0 -> 1.16 lengthen on the 3 growing icicles only
      stretch(1 + p * 0.16);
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
      data-paused={reducedMotion || !inView ? "true" : "false"}
      className="frost-icicles-bar"
    >
      {/* Behind the ledge they hang from */}
      {[...GROWING].map((i) => {
        const ice = EAVE_FRINGE.icicles[i];
        return (
          <span
            key={i}
            className="frost-icicle-grow"
            style={{ ...LONE, left: `calc(50% + ${ice.x - (EAVE.width + LONE.width) / 2}px)` }}
          >
            <LoneIcicleArt ice={ice} {...LONE} idPrefix="eave" />
          </span>
        );
      })}
      <div className="frost-icicles-still">
        <IcicleFringeArt fringe={EAVE_FRINGE} {...EAVE} idPrefix="eave" omit={GROWING} />
      </div>
      {[...GROWING].map((i, order) => {
        const ice = EAVE_FRINGE.icicles[i];
        return (
          <span
            key={i}
            className="icicle-drip"
            style={
              {
                left: `calc(50% + ${ice.x - EAVE.width / 2}px)`,
                top: ice.length + 6,
                "--drip-delay": `${order * 2.7}s`,
              } as CSSProperties
            }
          />
        );
      })}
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
