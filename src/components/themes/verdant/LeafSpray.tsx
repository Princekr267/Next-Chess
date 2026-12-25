"use client";

import { useEffect, useRef } from "react";
import { paintSpray, SPRAY_BOX, type SprayLeaf } from "@/lib/themes/verdant/leaf-spray";

/** A sprig of wet leaves for a card's corner. Painted once, after the page settles. */
export function LeafSpray({ leaves, className, frosted = false }: { leaves: readonly SprayLeaf[]; className: string; frosted?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const timer = window.setTimeout(() => {
      const size = canvas.clientWidth || SPRAY_BOX;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      if (paintSpray(canvas, leaves, size * Math.max(1.25, ratio), frosted)) canvas.dataset.ready = "true";
    }, 40);
    return () => window.clearTimeout(timer);
  }, [leaves, frosted]);

  return <canvas ref={ref} className={className} />;
}
