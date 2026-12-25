"use client";

import { useEffect, useRef } from "react";
import { growBolt } from "@/lib/themes/weather/lightning";
import { swellDurationMs, swellKeyframes } from "@/lib/themes/weather/thunder";
import { WEATHER_THUNDER_EVENT, type WeatherThunderDetail } from "@/lib/themes/weather/thunder-events";

/**
 * A faint, far-off strike in the sky, behind the leaves. It lights up with the
 * same slow swell as the sky, so it never flashes faster than the sky does.
 */
export function VerdantBolt() {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    let glow: Animation | undefined;
    const onThunder = (e: Event) => {
      const svg = svgRef.current;
      const plan = (e as CustomEvent<WeatherThunderDetail>).detail.bolt;
      if (!svg || !plan) return;
      const { channel, branches } = growBolt(Math.random);
      const [halo, core, twigs] = svg.querySelectorAll("path");
      halo.setAttribute("d", channel);
      core.setAttribute("d", channel);
      twigs.setAttribute("d", branches.join(""));
      // Beside the board, on either side.
      svg.style.left = `${Math.random() < 0.5 ? 6 + Math.random() * 14 : 62 + Math.random() * 14}%`;
      glow?.cancel();
      glow = svg.animate?.(
        swellKeyframes(plan).map((k) => ({ ...k, opacity: Math.min(0.75, (k.opacity / plan.peak) * 0.75) })),
        swellDurationMs(plan) * 0.7,
      );
    };
    window.addEventListener(WEATHER_THUNDER_EVENT, onThunder);
    return () => {
      window.removeEventListener(WEATHER_THUNDER_EVENT, onThunder);
      glow?.cancel();
    };
  }, []);

  return (
    <svg ref={svgRef} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="verdant-bolt">
      <path className="verdant-bolt-halo" />
      <path className="verdant-bolt-core" />
      <path className="verdant-bolt-twigs" />
    </svg>
  );
}
