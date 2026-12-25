"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { usePathname } from "next/navigation";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { useLowPower } from "@/components/themes/weather/useLowPower";
import { useOsReducedMotion } from "@/components/themes/weather/useOsReducedMotion";
import { FOG_PEAK_OPACITY, FOG_TINT, FOG_TINT_LANDING } from "@/lib/themes/weather/fog-field";
import { createFogRunner } from "@/lib/themes/weather/fog-runner";
import { registerWeatherCompanion } from "@/lib/themes/weather/weather-companions";
import "./frost-fog.css";

const fogStyle = (tint: readonly number[]) =>
  ({ "--fog-tint": tint.join(" "), "--fog-peak": FOG_PEAK_OPACITY }) as CSSProperties;
const PAGE_STYLE = fogStyle(FOG_TINT);
const LANDING_STYLE = fogStyle(FOG_TINT_LANDING);

/**
 * Freezing fog resting behind every Frost page. The cursor sweeps it aside and
 * it slowly closes again; on phones scrolling blows it along. Reduced motion
 * keeps a still gradient; low power and reduced effects render nothing.
 */
export default function FrostFog({ reduceEffects }: { reduceEffects: boolean }) {
  const pathname = usePathname();
  const game = Boolean(pathname?.startsWith("/play"));
  const landing = pathname === "/";
  const { reduceMotion } = useReduceMotionPreference();
  const osReduced = useOsReducedMotion();
  const lowPower = useLowPower();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const off = lowPower || reduceEffects;
  const still = reduceMotion || osReduced;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    return registerWeatherCompanion(createFogRunner(canvas, landing ? FOG_TINT_LANDING : FOG_TINT));
  }, [off, still, landing]);

  if (off) return null;
  return (
    <div
      aria-hidden="true"
      data-testid="frost-fog"
      data-still={still ? "true" : "false"}
      data-game={game ? "true" : "false"}
      className="frost-fog"
      style={landing ? LANDING_STYLE : PAGE_STYLE}
    >
      {/* The board column has to stay clear, so the game screen has none. */}
      {still && !game && <div className="frost-fog-breath" />}
      {!still && <canvas ref={canvasRef} className="frost-fog-canvas" />}
    </div>
  );
}
