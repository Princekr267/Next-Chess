"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { readBrowserPowerSignals, resolvePowerTier } from "@/lib/themes/power-tier";
import { readStorm, STORM_LEVELS, subscribeStorm } from "@/lib/themes/weather/storm";
import { isWeatherAllowed, type WeatherKind } from "@/lib/themes/weather/weather-core";
import { createWeatherEngine, type WeatherLight } from "@/lib/themes/weather/weather-engine";
import { useOsReducedMotion } from "./useOsReducedMotion";
import "./weather.css";

/** Verdant's lantern hangs top right; drops passing it catch the light. */
const RAIN_LIGHT: WeatherLight = { x: 0.9, y: 0.2, radius: 300 };

/**
 * Lazy fixed canvas behind the page for rain and snow themes. Weather lands on
 * the footer's top edge. Reduced motion, reduced effects and low-power devices
 * render nothing, which leaves the static ground.
 */
export default function WeatherLayer({
  kind,
  reduceEffects,
}: {
  kind: WeatherKind;
  reduceEffects: boolean;
}) {
  const pathname = usePathname();
  const { reduceMotion } = useReduceMotionPreference();
  const osReduced = useOsReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRoute = Boolean(pathname?.startsWith("/play"));
  const reduced = reduceMotion || osReduced;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Phones run weather at reduced density, so the small-touch-screen rule is
    // skipped here; CPU, memory and preference limits still apply.
    const { tier } = resolvePowerTier({
      ...readBrowserPowerSignals({ reduceEffects, reduceMotion: reduced }),
      coarsePointer: false,
    });
    if (!isWeatherAllowed({ reduceMotion: reduced, reduceEffects, tier })) return;

    const root = document.documentElement;
    const engine = createWeatherEngine(canvas, {
      kind,
      gameRoute,
      light: kind === "rain" ? RAIN_LIGHT : null,
      rain: STORM_LEVELS[readStorm()].rain,
    });
    const stopStorm = subscribeStorm(() => engine.setRain(STORM_LEVELS[readStorm()].rain));
    root.dataset.weather = kind;
    return () => {
      stopStorm();
      engine.dispose();
      delete root.dataset.weather;
    };
  }, [kind, gameRoute, reduced, reduceEffects]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="weather-layer"
      data-weather-kind={kind}
      className="weather-canvas"
    />
  );
}
