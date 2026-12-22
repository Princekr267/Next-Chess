"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { OVERLAY_Z_CLASSES } from "@/lib/overlay";
import { frond } from "@/lib/themes/frond";
import {
  applySunCssVars,
  applySunSkyVars,
  clampPhase,
  readSunPreferences,
  SUN_CHANGE_EVENT,
  SUN_POPOVER_OPEN_EVENT,
  sunState,
} from "@/lib/themes/sun";
import { SunChip } from "./SunChip";
import { SolsticeBackdrop } from "./SolsticeBackdrop";
import { useThemeOptional } from "./ThemeProvider";

const DRIFT_HALF_CYCLE_MS = 10 * 60 * 1000; // 10 minutes sunrise -> sunset
const SKY_TICK_MS = 1000;
const SHADOW_TICK_MS = 30_000;

const FROND_PATH_A = frond("summer-frond-main", {
  leaflets: 9,
  length: 165,
  droop: 58,
  width: 1.05,
});
const FROND_PATH_B = frond("summer-frond-side", {
  leaflets: 7,
  length: 135,
  droop: 44,
  width: 0.9,
});

function pingPongPhase(
  startPhase: number,
  elapsedMs: number,
  direction: 1 | -1,
): number {
  const delta = elapsedMs / DRIFT_HALF_CYCLE_MS;
  const raw = direction === 1 ? startPhase + delta : startPhase - delta;
  const mod = ((raw % 2) + 2) % 2;
  return clampPhase(mod <= 1 ? mod : 2 - mod);
}

/**
 * Single atmospheric DOM container for SUMMER-3 (<= 30 DOM nodes total):
 * - Calm pages: fixed sky backdrop, revolving clay sun disc, soft light shaft,
 *   procedural opposite-corner palm frond shadows, 3 clay clouds, coastal dune & water
 *   ground band (with Inflatable Knight float & Sandcastle Rook), and corner palm leaves.
 * - /play: static ground band only (no sky backdrop or sun disc).
 * - Pauses when document.hidden or Reduce motion / Reduce effects is enabled.
 */
export function SummerDecor() {
  const pathname = usePathname();
  const theme = useThemeOptional();
  const { reduceMotion } = useReduceMotionPreference();
  const [isHidden, setIsHidden] = useState(false);

  const isSummer = Boolean(theme?.isMounted && theme.themeId === "summer");
  const isHomeRoute = pathname === "/";
  const isPlayRoute = Boolean(pathname?.startsWith("/play"));
  const reduced = Boolean(theme?.reduceEffects || reduceMotion);
  const canDrift = Boolean(isSummer && !isHomeRoute && !isPlayRoute && !reduced && !isHidden);

  useEffect(() => {
    const onVis = () => setIsHidden(document.hidden);
    if (document.hidden) queueMicrotask(onVis);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    if (!isSummer) return;
    let disposeSync: (() => void) | null = null;
    let cancelled = false;
    void import("@/lib/themes/sun-cycle").then((mod) => {
      if (cancelled) return;
      disposeSync = mod.mountSunCycleSync();
    });
    return () => {
      cancelled = true;
      disposeSync?.();
    };
  }, [isSummer]);

  useEffect(() => {
    if (!canDrift) {
      delete document.documentElement.dataset.sunDrifting;
      return;
    }

    let anchorPrefs = readSunPreferences();
    if (anchorPrefs.mode !== "manual" || anchorPrefs.drift === false) {
      delete document.documentElement.dataset.sunDrifting;
      return;
    }

    let anchorPhase = anchorPrefs.phase;
    let anchorAt = Date.now();
    let dir: 1 | -1 = anchorPhase >= 0.99 ? -1 : 1;
    let lastShadowSyncAt = Date.now();

    document.documentElement.dataset.sunDrifting = "true";

    const resetAnchor = () => {
      anchorPrefs = readSunPreferences();
      anchorPhase = anchorPrefs.phase;
      anchorAt = Date.now();
      dir = anchorPhase >= 0.99 ? -1 : 1;
      lastShadowSyncAt = Date.now();
    };

    const tick = () => {
      if (document.hidden || document.documentElement.dataset.sunDragging === "true") {
        return;
      }
      if (anchorPrefs.mode !== "manual" || anchorPrefs.drift === false) return;

      const now = Date.now();
      const nextPhase = pingPongPhase(anchorPhase, now - anchorAt, dir);
      const nextState = sunState(nextPhase);
      applySunSkyVars(nextState);

      if (now - lastShadowSyncAt >= SHADOW_TICK_MS) {
        lastShadowSyncAt = now;
        applySunCssVars(nextState, { throttleMs: 1000 });
      }
    };

    window.addEventListener(SUN_CHANGE_EVENT, resetAnchor);
    const interval = setInterval(tick, SKY_TICK_MS);

    return () => {
      clearInterval(interval);
      window.removeEventListener(SUN_CHANGE_EVENT, resetAnchor);
      delete document.documentElement.dataset.sunDrifting;
    };
  }, [canDrift]);

  if (!isSummer) {
    return null;
  }

  if (isHomeRoute) {
    return <SolsticeBackdrop isPlayRoute={false} />;
  }

  return (
    <>
      <SolsticeBackdrop isPlayRoute={isPlayRoute} />
      <div
        aria-hidden="true"
        data-testid="summer-decor"
      data-paused={isHidden || reduced ? "true" : "false"}
      className="summer-decor fixed inset-0 z-0 pointer-events-none overflow-hidden"
    >
      {!isPlayRoute && (
        <>
          {/* a) Sky gradient fading to warm-white */}
          <div className="summer-sky-backdrop absolute inset-0 pointer-events-none" />

          {/* Revolving clay sun disc */}
          <div
            data-testid="summer-sky-sun"
            onClick={() => window.dispatchEvent(new CustomEvent(SUN_POPOVER_OPEN_EVENT))}
            className="summer-sky-sun pointer-events-auto cursor-pointer"
            title="Adjust sun position"
          />

          {/* b) Single soft light shaft aligned to sun angle (<= 6% opacity) */}
          <div data-testid="summer-light-shaft" className="summer-light-shaft" />

          {/* c) Top-corner blurred palm-frond multiply shadows opposite the sun */}
          <svg
            data-testid="summer-frond-shadows"
            viewBox="-10 -65 230 210"
            className="summer-frond-shadows text-[var(--ink-dark)]"
          >
            <path d={FROND_PATH_A} fill="currentColor" className="summer-frond-sway-a" />
            <path
              d={FROND_PATH_B}
              fill="currentColor"
              transform="translate(18, 12) rotate(24)"
              className="summer-frond-sway-b"
            />
          </svg>

          {/* d) Three soft stacked-radial clay clouds drifting >= 100s at upper margins */}
          <div data-testid="summer-cloud-a" className="summer-cloud summer-cloud-a" />
          <div data-testid="summer-cloud-b" className="summer-cloud summer-cloud-b" />
          <div data-testid="summer-cloud-c" className="summer-cloud summer-cloud-c" />
        </>
      )}

      {/* e) Bottom Ground Band (2 sand dunes, water strip with caustic highlight, 2 clay props) */}
      <div
        data-testid="summer-ground-band"
        data-static={isPlayRoute || reduced ? "true" : "false"}
        className="summer-ground-band fixed inset-x-0 bottom-0 h-20 sm:h-24 pointer-events-none overflow-hidden"
      >
        <svg
          viewBox="0 0 1200 100"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full"
        >
          {/* Water strip */}
          <rect x="0" y="54" width="1200" height="46" fill="var(--pool-teal)" fillOpacity="0.22" />
          {/* Caustic surface shimmer */}
          <path
            d="M0 64 Q 180 54 360 64 T 720 62 T 1080 65 T 1200 62"
            fill="none"
            stroke="var(--sun-cycle-water-glint, var(--glaze-white))"
            strokeOpacity="0.6"
            strokeWidth="2"
            className="summer-water-caustic"
          />
          {/* Back sand dune */}
          <path
            d="M0 74 Q 260 44 540 72 T 1060 66 T 1200 72 L 1200 100 L 0 100 Z"
            fill="var(--sand-dune)"
            fillOpacity="0.82"
          />
          {/* Foreground sand dune */}
          <path
            d="M0 84 Q 320 62 660 82 T 1200 78 L 1200 100 L 0 100 Z"
            fill="var(--sand-dune)"
          />
        </svg>

        {/* Sandcastle Rook resting on lower-left sand */}
        <svg
          data-testid="summer-prop-sandcastle"
          viewBox="0 0 56 48"
          className="summer-prop-sandcastle absolute bottom-2 left-10 sm:left-24 w-11 h-10 sm:w-14 sm:h-12"
        >
          <path
            d="M14 14 H19 V19 H25 V14 H31 V19 H37 V14 H42 V24 L40 42 H16 L14 24 Z"
            fill="var(--sand-dune)"
            stroke="var(--bisque-clay)"
            strokeOpacity="0.35"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M17 19 H39 M22 42 C22 33, 34 33, 34 42"
            fill="none"
            stroke="var(--glaze-white)"
            strokeOpacity="0.72"
            strokeWidth="1.5"
          />
        </svg>

        {/* Inflatable Knight pool float bobbing +-1.2deg in lower-right water */}
        <svg
          data-testid="summer-prop-knight-float"
          viewBox="0 0 64 68"
          className="summer-prop-knight absolute bottom-3 right-12 sm:right-28 w-12 h-12 sm:w-14 sm:h-14"
        >
          <ellipse
            cx="32"
            cy="52"
            rx="20"
            ry="11"
            fill="var(--ink-dark)"
            fillOpacity="0.16"
          />
          <ellipse
            cx="32"
            cy="44"
            rx="21"
            ry="13"
            fill="var(--coral-action)"
          />
          <path
            d="M25 40 C23 27, 26 16, 35 12 C40 10, 44 15, 43 20 L38 24 C36 27, 39 33, 39 39 Z"
            fill="var(--coral-action)"
          />
        </svg>

        {!isPlayRoute && (
          <>
            {/* f) Cropped clay corner palm-leaf clusters behind footer edges */}
            <svg
              data-testid="summer-palm-corner-left"
              viewBox="0 0 90 90"
              className="summer-corner-palm absolute bottom-0 left-0 w-14 h-14 sm:w-20 sm:h-20"
            >
              <path
                d="M0 90 Q12 42 54 18 Q28 52 14 90 Z"
                fill="var(--pool-teal)"
                fillOpacity="0.88"
              />
              <path
                d="M0 90 Q34 52 84 48 Q46 72 22 90 Z"
                fill="var(--lagoon-aqua)"
                fillOpacity="0.85"
              />
            </svg>
            <svg
              data-testid="summer-palm-corner-right"
              viewBox="0 0 90 90"
              className="summer-corner-palm absolute bottom-0 right-0 w-14 h-14 sm:w-20 sm:h-20"
            >
              <path
                d="M90 90 Q78 42 36 18 Q62 52 76 90 Z"
                fill="var(--pool-teal)"
                fillOpacity="0.88"
              />
              <path
                d="M90 90 Q56 52 6 48 Q44 72 68 90 Z"
                fill="var(--lagoon-aqua)"
                fillOpacity="0.85"
              />
            </svg>
          </>
        )}
      </div>
      </div>

      {/* Headless popover host triggered by clicking the sky sun disc on sub-pages */}
      {!isPlayRoute && (
        <div className={`fixed top-20 right-4 ${OVERLAY_Z_CLASSES.overlay} pointer-events-auto`}>
          <SunChip variant="desktop" triggerHidden />
        </div>
      )}
    </>
  );
}
