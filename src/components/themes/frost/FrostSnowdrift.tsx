"use client";

import { useFooterGround } from "@/components/themes/touches/useFooterGround";
import { createSnowfieldRunner } from "@/lib/themes/frost/snowfield-runner";
import "./frost-drift.css";

/**
 * Fresh snow at the edge of a wood, along the top of Frost's footer. A click
 * scatters it and leaves a dent that fills in again. The weather engine finds
 * it by `data-snow-surface` and settles flakes on the crests.
 */
export function FrostSnowdrift({ still }: { still: boolean }) {
  const { ref, canvasRef, running } = useFooterGround(createSnowfieldRunner, still);
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-testid="frost-snowdrift"
      data-paused={running ? "false" : "true"}
      className="frost-drift"
    >
      <canvas ref={canvasRef} className="frost-drift-art" />
      <div className="frost-drift-clip">
        <div data-snow-surface="" className="frost-drift-surface" />
      </div>
    </div>
  );
}
