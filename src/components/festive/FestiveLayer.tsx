"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { usePathname } from "next/navigation";
import { mountThemeFx } from "@/lib/themes/fx";
import { generateWinterSpecks } from "@/lib/winter-specks";
import { generateCornerFrostScenes, type FrostCornerScene } from "@/lib/frost-bg";
import { useThemeOptional } from "@/components/themes/ThemeProvider";
import { useFestiveState } from "./useFestiveState";

const CORNER_ANCHOR_CLASSES: Record<FrostCornerScene["id"], string> = {
  topLeft: "top-0 left-0",
  topRight: "top-0 right-0",
  bottomLeft: "bottom-0 left-0",
  bottomRight: "bottom-0 right-0",
};

const CORNER_FLIP_CLASSES: Record<FrostCornerScene["id"], string> = {
  topLeft: "",
  topRight: "-scale-x-100",
  bottomLeft: "-scale-y-100",
  bottomRight: "-scale-100",
};

const CORNER_SCENES = generateCornerFrostScenes("next-chess-corner-frost-v3");

interface WinterCornerFrostOverlayProps {
  backdropRef?: React.RefObject<HTMLDivElement | null>;
  idPrefix?: string;
  testId?: string;
}

/**
 * Shared corner frost & cold-crack SVG backdrop used by both page-level FestiveLayer
 * and inside FocusLayout so native fullscreen and focus mode carry the exact winter surface.
 */
export function WinterCornerFrostOverlay({
  backdropRef,
  idPrefix = "page",
  testId = "winter-frost-backdrop",
}: WinterCornerFrostOverlayProps) {
  const cornerScenes = useMemo(() => Object.values(CORNER_SCENES), []);

  return (
    <div
      ref={backdropRef}
      aria-hidden="true"
      data-testid={testId}
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
    >
      {/* Real crystalline grain & smoky weakened-ice vignette: persistent on top, scroll-fading on bottom */}
      <div className="winter-frost-corner-rime-top absolute inset-0" />
      <div className="winter-frost-corner-rime-bottom absolute inset-0" />

      {cornerScenes.map((scene) => (
        <div
          key={scene.id}
          data-corner={scene.id}
          className={`winter-frost-corner absolute ${CORNER_ANCHOR_CLASSES[scene.id]}`}
        >
          <svg
            width={scene.width}
            height={scene.height}
            viewBox={`0 0 ${scene.width} ${scene.height}`}
            className={`${CORNER_FLIP_CLASSES[scene.id]} w-[225px] sm:w-[330px] lg:w-auto h-auto max-w-[54vw] block`}
          >
            <defs>
              <linearGradient
                id={`frost-shear-${idPrefix}-${scene.id}`}
                x1="0%"
                y1="0%"
                x2="85%"
                y2="85%"
              >
                <stop offset="0%" stopColor="var(--ice-glacier, white)" stopOpacity="0.95" />
                <stop offset="55%" stopColor="var(--ice-rime, currentColor)" stopOpacity="0.45" />
                <stop offset="100%" stopColor="var(--ice-frost, currentColor)" stopOpacity="0" />
              </linearGradient>
              {scene.cracks.map((cr, idx) => (
                <linearGradient
                  key={`grad-${idx}`}
                  id={`frost-crack-${idPrefix}-${scene.id}-${idx}`}
                  x1={`${cr.x1Pct}%`}
                  y1={`${cr.y1Pct}%`}
                  x2={`${cr.x2Pct}%`}
                  y2={`${cr.y2Pct}%`}
                >
                  <stop offset="0%" stopColor="white" stopOpacity={cr.peakOpacity} />
                  <stop offset="48%" stopColor="var(--base-text-light, white)" stopOpacity={cr.peakOpacity * 0.48} />
                  <stop offset="82%" stopColor="var(--ice-rime, currentColor)" stopOpacity={cr.peakOpacity * 0.14} />
                  <stop offset="100%" stopColor="var(--ice-rime, currentColor)" stopOpacity="0" />
                </linearGradient>
              ))}
            </defs>

            {scene.crusts.map((c, idx) => (
              <path
                key={`crust-${idx}`}
                d={c.d}
                fill="var(--base-text-light, white)"
                fillOpacity={c.opacity}
              />
            ))}

            <g data-frost-role="shear">
              {scene.cracks.map((cr, idx) =>
                cr.shearPocketD ? (
                  <path
                    key={`shear-${idx}`}
                    d={cr.shearPocketD}
                    fill={`url(#frost-shear-${idPrefix}-${scene.id})`}
                    fillOpacity={cr.shearOpacity}
                  />
                ) : null,
              )}
            </g>

            {scene.cracks.map((cr, idx) => (
              <path
                key={`crack-${idx}`}
                data-frost-role={cr.shearOpacity > 0 ? "crack" : "twig"}
                d={cr.polygonD}
                fill={`url(#frost-crack-${idPrefix}-${scene.id}-${idx})`}
              />
            ))}

            {scene.particles.map((pt, idx) => (
              <circle
                key={`pt-${idx}`}
                cx={pt.cx}
                cy={pt.cy}
                r={pt.r}
                fill="var(--ice-glacier, white)"
                fillOpacity={pt.opacity}
              />
            ))}
          </svg>
        </div>
      ))}
    </div>
  );
}

const FROST_FADE_STEPS = 24;

/**
 * Hydration-safe calm-screen FX layer for Frost specks, pausing on hidden tabs.
 * When rendered standalone without `ThemeProvider` (e.g. unit tests), it also
 * delegates `mountThemeFx`; inside the app root `ThemeProvider` owns `mountThemeFx`.
 */
export function FestiveLayer() {
  const pathname = usePathname();
  const themeCtx = useThemeOptional();
  const { isMounted, isActive } = useFestiveState();
  const [isHidden, setIsHidden] = useState(false);
  const backdropRef = useRef<HTMLDivElement>(null);

  const specks = useMemo(() => generateWinterSpecks("next-chess-specks"), []);

  const isCalmScreen = !pathname?.startsWith("/play");

  useEffect(() => {
    if (!isMounted || !isActive || !isCalmScreen) return;
    let rafId: number | null = null;

    const updateScrollVars = () => {
      rafId = null;
      const el = backdropRef.current;
      if (!el) return;
      const docEl = document.documentElement;
      if (docEl.dataset.reduceMotion === "true") {
        el.style.setProperty("--frost-scroll", "0");
        return;
      }
      const scrollY = Math.max(0, window.scrollY || 0);
      const fadeSpan = Math.max(360, (docEl.scrollHeight - window.innerHeight) * 0.72);
      const progress = Math.min(1, Math.max(0, scrollY / fadeSpan));
      // Every change redraws all the frost, so it fades in steps and CSS eases between them.
      const stepped = (Math.ceil(progress * FROST_FADE_STEPS) / FROST_FADE_STEPS).toFixed(3);
      if (el.style.getPropertyValue("--frost-scroll") !== stepped) el.style.setProperty("--frost-scroll", stepped);
    };

    const onScroll = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(updateScrollVars);
    };

    updateScrollVars();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [isMounted, isActive, isCalmScreen]);

  useEffect(() => {
    if (themeCtx || !isMounted) return;
    return mountThemeFx(isActive ? "frost" : "classic");
  }, [themeCtx, isMounted, isActive]);

  useEffect(() => {
    if (!isMounted || !isActive) return;

    const onVisibilityChange = () => {
      setIsHidden(document.hidden);
    };

    if (document.hidden) {
      queueMicrotask(onVisibilityChange);
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [isMounted, isActive]);

  if (!isMounted || !isActive) {
    return null;
  }

  return (
    <>
      {/* Subtle natural corner frost texture + scroll-reactive cold corner cracks */}
      <WinterCornerFrostOverlay
        backdropRef={backdropRef}
        idPrefix="page"
        testId="winter-frost-backdrop"
      />

      {/* Sparse lower-area drift specks strictly on calm screens */}
      {isCalmScreen && (
        <div
          aria-hidden="true"
          data-testid="winter-specks-layer"
          data-paused={isHidden ? "true" : "false"}
          className="winter-specks-layer fixed inset-0 z-0 pointer-events-none overflow-hidden"
        >
          {specks.map((speck) => (
            <span
              key={speck.id}
              className={`winter-speck ${speck.showOnMobile ? "block" : "hidden sm:block"}`}
              style={
                {
                  left: `${speck.leftPct}%`,
                  top: `${speck.topPct}%`,
                  width: `${speck.sizePx}px`,
                  height: `${speck.sizePx}px`,
                  "--speck-opacity": speck.opacity,
                  "--drift-x": `${speck.driftXPx}px`,
                  "--drift-y": `${speck.driftYPx}px`,
                  "--drift-dur": `${speck.durationSec}s`,
                  "--drift-delay": `${speck.delaySec}s`,
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}
    </>
  );
}
