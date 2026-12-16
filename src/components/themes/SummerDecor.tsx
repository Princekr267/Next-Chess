"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import {
  applySunCssVars,
  applySunSkyVars,
  clampPhase,
  readSunPreferences,
  SUN_CHANGE_EVENT,
  SUN_POPOVER_OPEN_EVENT,
  sunState,
} from "@/lib/themes/sun";
import { useThemeOptional } from "./ThemeProvider";

const DRIFT_HALF_CYCLE_MS = 10 * 60 * 1000; // 10 minutes sunrise -> sunset
const SKY_TICK_MS = 1000;
const SHADOW_TICK_MS = 30_000;

/**
 * Computes continuous ping-pong solar phase (`0 -> 1 -> 0`) without jumps.
 */
function pingPongPhase(startPhase: number, elapsedMs: number, direction: 1 | -1): number {
  const delta = elapsedMs / DRIFT_HALF_CYCLE_MS;
  const raw = direction === 1 ? startPhase + delta : startPhase - delta;
  const mod = ((raw % 2) + 2) % 2;
  return clampPhase(mod <= 1 ? mod : 2 - mod);
}

/**
 * Single atmospheric DOM container for SUMMER-3:
 * - Lives outside <main>, aria-hidden, pointer-events: none
 * - Calm pages only (hidden on /play); holds the fixed sky gradient & clay sun disc
 * - Home page runs gentle 10-min ping-pong solar drift (1s sky transform, 30s eased shadows)
 */
export function SummerDecor() {
  const pathname = usePathname();
  const theme = useThemeOptional();
  const { reduceMotion } = useReduceMotionPreference();
  const [isHidden, setIsHidden] = useState(false);

  const isSummer = Boolean(theme?.isMounted && theme.themeId === "summer");
  const isPlayRoute = Boolean(pathname?.startsWith("/play"));
  const canDrift = Boolean(
    isSummer &&
      pathname === "/" &&
      !theme?.reduceEffects &&
      !reduceMotion &&
      !isHidden,
  );

  useEffect(() => {
    const onVis = () => setIsHidden(document.hidden);
    if (document.hidden) queueMicrotask(onVis);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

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

  if (!isSummer || isPlayRoute) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      data-testid="summer-decor"
      data-paused={isHidden ? "true" : "false"}
      className="summer-decor fixed inset-0 z-0 pointer-events-none overflow-hidden"
    >
      <div className="summer-sky-backdrop absolute inset-0 pointer-events-none" />
      <div
        data-testid="summer-sky-sun"
        onClick={() => window.dispatchEvent(new CustomEvent(SUN_POPOVER_OPEN_EVENT))}
        className="summer-sky-sun pointer-events-auto cursor-pointer"
        title="Adjust sun position"
      />
    </div>
  );
}
