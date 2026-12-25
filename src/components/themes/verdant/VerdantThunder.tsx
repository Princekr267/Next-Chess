"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { useOsReducedMotion } from "@/components/themes/weather/useOsReducedMotion";
import { OVERLAY_Z_CLASSES } from "@/lib/overlay";
import {
  createThunderScheduler,
  swellDurationMs,
  swellKeyframes,
} from "@/lib/themes/weather/thunder";
import {
  GAME_MOMENT_EVENT,
  isBoardOnPage,
  publishThunder,
  readThunderPref,
  subscribeThunderPref,
} from "@/lib/themes/weather/thunder-events";
import { VerdantBolt } from "./VerdantBolt";

/**
 * Now and then a storm: the sky lights up from where the bolt (VerdantBolt)
 * comes down, then the thunder arrives.
 * Reduced motion and reduced effects turn it off; low-power devices keep the
 * sound and skip the light.
 */
export function VerdantThunder({
  reduceEffects,
  lowPower,
}: {
  reduceEffects: boolean;
  lowPower: boolean;
}) {
  const { reduceMotion } = useReduceMotionPreference();
  const osReduced = useOsReducedMotion();
  const wanted = useSyncExternalStore(subscribeThunderPref, readThunderPref, () => true);
  const enabled = wanted && !reduceMotion && !osReduced && !reduceEffects;
  const skyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!enabled) return;
    let swell: Animation | undefined;
    const scheduler = createThunderScheduler({
      rand: Math.random,
      now: () => performance.now(),
      isPlaying: isBoardOnPage,
      visible: !document.hidden,
      onThunder: (plan) => {
        // Mostly beside the text column, on either side.
        const side = 0.08 + Math.random() * 0.24;
        const x = Math.random() < 0.5 ? side : 1 - side;
        const sky = skyRef.current;
        if (sky && !lowPower) {
          sky.style.setProperty("--strike-x", `${x * 100}%`);
          swell?.cancel();
          swell = sky.animate?.(swellKeyframes(plan), swellDurationMs(plan));
        }
        publishThunder({ soundDelayMs: plan.soundDelayMs, bolt: lowPower || isBoardOnPage() ? undefined : { plan, x } });
      },
    });
    const onMoment = () => {
      swell?.cancel();
      scheduler.noteMoment();
    };
    const onVisibility = () => scheduler.setVisible(!document.hidden);
    window.addEventListener(GAME_MOMENT_EVENT, onMoment);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener(GAME_MOMENT_EVENT, onMoment);
      document.removeEventListener("visibilitychange", onVisibility);
      swell?.cancel();
      scheduler.dispose();
    };
  }, [enabled, lowPower]);

  if (!enabled || lowPower) return null;
  return (
    <>
      <div
        ref={skyRef}
        aria-hidden="true"
        data-testid="verdant-sky-light"
        className={`verdant-sky-light ${OVERLAY_Z_CLASSES.nav}`}
      />
      <VerdantBolt />
    </>
  );
}
