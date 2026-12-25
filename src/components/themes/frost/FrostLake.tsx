"use client";

import { useFooterGround } from "@/components/themes/touches/useFooterGround";
import { createLakeRunner } from "@/lib/themes/frost/lake-runner";
import type { SprayLeaf } from "@/lib/themes/verdant/leaf-spray";
import { LeafSpray } from "../verdant/LeafSpray";
import "./frost-lake.css";

/** Ferns stiff with hoarfrost, leaning in from each bank. */
const LEFT_BANK: readonly SprayLeaf[] = [
  { kind: "fern", x: 4, y: 88, length: 104, width: 40, rotation: -122, arc: 30 },
  { kind: "fern", x: 2, y: 96, length: 92, width: 36, rotation: -92, arc: 24 },
  { kind: "fern", x: 8, y: 92, length: 58, width: 26, rotation: -150, arc: -16 },
];
const RIGHT_BANK: readonly SprayLeaf[] = [
  { kind: "fern", x: 117, y: 92, length: 98, width: 38, rotation: 118, arc: -34 },
  { kind: "fern", x: 116, y: 94, length: 74, width: 30, rotation: 90, arc: -18 },
];

/**
 * The frozen lake along the top of Frost's footer: cracked black ice, loose
 * snow on the wind, and a cabin's light on the far shore. The ice lights up
 * under the cursor.
 */
export function FrostLake({ still }: { still: boolean }) {
  const { ref, canvasRef, running } = useFooterGround(createLakeRunner, still);
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-testid="frost-lake"
      data-ground-scene=""
      data-paused={running ? "false" : "true"}
      className="frost-lake"
    >
      <canvas ref={canvasRef} className="lake-ice" />
      <LeafSpray frosted leaves={LEFT_BANK} className="lake-bank lake-bank--left" />
      <LeafSpray frosted leaves={RIGHT_BANK} className="lake-bank lake-bank--right" />
    </div>
  );
}
