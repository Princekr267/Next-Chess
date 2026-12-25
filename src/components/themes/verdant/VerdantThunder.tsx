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
import { readStorm, STORM_LEVELS, subscribeStorm } from "@/lib/themes/weather/storm";
import {
  GAME_MOMENT_EVENT,
  publishThunder,
  readThunderPref,
  subscribeThunderPref,
} from "@/lib/themes/weather/thunder-events";

/**
 * Occasional distant thunder: one slow swell of sky light and a far-off bolt
 * (VerdantBolt), then the rumble. The rain slider sets how often, and light rain
 * brings none.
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
      isGameRoute: () => window.location.pathname.startsWith("/play"),
      storm: () => STORM_LEVELS[readStorm()].thunder,
      visible: !document.hidden,
      onThunder: (plan) => {
        if (!lowPower) {
          swell?.cancel();
          swell = skyRef.current?.animate?.(swellKeyframes(plan), swellDurationMs(plan));
        }
        const calm = lowPower || window.location.pathname.startsWith("/play");
        publishThunder({ soundDelayMs: plan.soundDelayMs, bolt: calm ? undefined : plan });
      },
    });
    const onMoment = () => {
      swell?.cancel();
      scheduler.noteMoment();
    };
    const onVisibility = () => scheduler.setVisible(!document.hidden);
    const stopStorm = subscribeStorm(scheduler.stormChanged);
    window.addEventListener(GAME_MOMENT_EVENT, onMoment);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopStorm();
      window.removeEventListener(GAME_MOMENT_EVENT, onMoment);
      document.removeEventListener("visibilitychange", onVisibility);
      swell?.cancel();
      scheduler.dispose();
    };
  }, [enabled, lowPower]);

  if (!enabled || lowPower) return null;
  return (
    <div
      ref={skyRef}
      aria-hidden="true"
      data-testid="verdant-sky-light"
      className={`verdant-sky-light ${OVERLAY_Z_CLASSES.nav}`}
    />
  );
}
