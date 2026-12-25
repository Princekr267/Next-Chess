"use client";

import { useEffect, useRef } from "react";
import { createFoliageRunner } from "@/lib/themes/verdant/foliage-runner";
import { registerWeatherCompanion } from "@/lib/themes/weather/weather-companions";

/**
 * Three depths of wet leaves framing the page, on one canvas. With
 * `interactive`, the weather loop bends them with gusts, raindrops and the
 * cursor. Without it they hold one still pose.
 */
export function VerdantFoliage({ interactive = false, lite = false }: { interactive?: boolean; lite?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const runner = createFoliageRunner(canvas, {
      lite,
      scale: () => parseFloat(getComputedStyle(canvas).getPropertyValue("--vd-scale")) || 1,
      onReady: () => {
        canvas.dataset.ready = "true";
      },
    });
    if (!runner) return;
    const release = interactive ? registerWeatherCompanion(runner) : null;
    window.addEventListener("resize", runner.redraw, { passive: true });
    return () => {
      release?.();
      window.removeEventListener("resize", runner.redraw);
      runner.dispose();
    };
  }, [interactive, lite]);

  return <canvas ref={canvasRef} className="verdant-foliage" data-testid="verdant-foliage" />;
}
