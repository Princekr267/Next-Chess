"use client";

import { useEffect, useRef } from "react";
import { OVERLAY_Z_CLASSES } from "@/lib/overlay";
import { growStrike, paintStrike } from "@/lib/themes/weather/lightning";
import { BOLT_LEADER_MS, boltDurationMs, boltKeyframes } from "@/lib/themes/weather/thunder";
import { WEATHER_THUNDER_EVENT, type WeatherThunderDetail } from "@/lib/themes/weather/thunder-events";

/** Sharp enough for a thin core, without a full 3x canvas on phones. */
const MAX_DPR = 1.5;

/**
 * The lightning bolt, in front of the page. Each strike is painted once; after
 * that only the canvas opacity and its top-down reveal are animated.
 */
export function VerdantBolt() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let light: Animation | undefined;
    const release = () => {
      canvas.width = 0;
      canvas.height = 0;
    };
    const onThunder = (e: Event) => {
      const { bolt } = (e as CustomEvent<WeatherThunderDetail>).detail;
      if (!bolt || !canvas.animate) return;
      const width = window.innerWidth;
      const height = window.innerHeight;
      const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      light?.cancel();
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.scale(dpr, dpr);
      paintStrike(ctx, growStrike(Math.random, bolt.x * width, width, height), Math.random, height);
      canvas.animate([{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0 0)" }], BOLT_LEADER_MS);
      light = canvas.animate(boltKeyframes(bolt.plan), boltDurationMs(bolt.plan));
      light.onfinish = release;
    };
    window.addEventListener(WEATHER_THUNDER_EVENT, onThunder);
    return () => {
      window.removeEventListener(WEATHER_THUNDER_EVENT, onThunder);
      light?.cancel();
    };
  }, []);

  return <canvas ref={canvasRef} width={0} height={0} aria-hidden="true" className={`verdant-bolt ${OVERLAY_Z_CLASSES.nav}`} />;
}
