"use client";

import { VerdantBolt } from "@/components/themes/verdant/VerdantBolt";
import { VerdantFoliage } from "@/components/themes/verdant/VerdantFoliage";
import { VerdantLantern } from "@/components/themes/verdant/VerdantLantern";
import "@/components/themes/verdant/verdant.css";
import { useInView } from "./useInView";

/**
 * Verdant hero atmosphere: wet leaves at three depths and the paper lantern.
 */
export function MonsoonLanternAndDrops({
  reducedMotion = false,
}: {
  reducedMotion?: boolean;
}) {
  const { ref, inView } = useInView<HTMLDivElement>({ rootMargin: "60px 0px" });
  const paused = reducedMotion || !inView;

  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-paused={paused ? "true" : "false"}
      className="verdant-scene monsoon-atmosphere"
    >
      <VerdantBolt />
      <VerdantFoliage interactive={!reducedMotion} />
      <VerdantLantern idPrefix="vd-hero-lantern" interactive={!reducedMotion} />
    </div>
  );
}
