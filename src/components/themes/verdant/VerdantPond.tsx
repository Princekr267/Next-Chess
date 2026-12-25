"use client";

import { useFooterGround, type FooterGround } from "@/components/themes/touches/useFooterGround";
import type { GroundLayout } from "@/lib/themes/ground/ground-runner";
import type { SprayLeaf } from "@/lib/themes/verdant/leaf-spray";
import { createPondRunner } from "@/lib/themes/verdant/pond-runner";
import { readStorm, STORM_LEVELS, subscribeStorm } from "@/lib/themes/weather/storm";
import { LeafSpray } from "./LeafSpray";
import "./verdant-pond.css";

/** The same painted leaves as the garden, leaning over the water from each bank. */
const LEFT_BANK: readonly SprayLeaf[] = [
  { kind: "fern", x: 6, y: 84, length: 104, width: 42, rotation: -118, arc: 34 },
  { kind: "banana", x: 2, y: 96, length: 92, width: 25, rotation: -96, arc: 36 },
  { kind: "taro", x: 8, y: 88, length: 56, width: 42, rotation: -74, arc: -14 },
];
const RIGHT_BANK: readonly SprayLeaf[] = [
  { kind: "banana", x: 118, y: 92, length: 96, width: 27, rotation: 112, arc: -40 },
  { kind: "fern", x: 116, y: 90, length: 84, width: 36, rotation: 88, arc: -26 },
];

/** A pond that follows the rain slider for as long as it lives. */
function createRainyPond(canvas: HTMLCanvasElement, readLayout: () => GroundLayout): FooterGround | null {
  const rain = () => STORM_LEVELS[readStorm()].rain;
  const pond = createPondRunner(canvas, readLayout, rain());
  if (!pond) return null;
  const stopStorm = subscribeStorm(() => pond.setRain(rain()));
  return {
    setRunning: pond.setRunning,
    touch: pond.touch,
    dispose: () => {
      stopStorm();
      pond.dispose();
    },
  };
}

/**
 * The garden's pond, along the top of Verdant's footer: dark water that
 * drifts, mirrors the lantern, takes the rain, and answers the cursor.
 */
export function VerdantPond({ still }: { still: boolean }) {
  const { ref, canvasRef, running } = useFooterGround(createRainyPond, still);
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-testid="verdant-pond"
      data-ground-scene=""
      data-paused={running ? "false" : "true"}
      className="verdant-pond"
    >
      <canvas ref={canvasRef} className="pond-water" />
      <LeafSpray leaves={LEFT_BANK} className="pond-bank pond-bank--left" />
      <LeafSpray leaves={RIGHT_BANK} className="pond-bank pond-bank--right" />
    </div>
  );
}
