"use client";

import { useEffect, useRef } from "react";
import { useLowPower } from "@/components/themes/weather/useLowPower";
import { readGroundLayout, type GroundLayout } from "@/lib/themes/ground/ground-runner";
import { useInView } from "./useInView";

export interface FooterGround {
  setRunning: (running: boolean) => void;
  touch: (x: number, y: number) => void;
  dispose: () => void;
}

/**
 * Drives a footer's painted ground: runs it only on screen, holds one still
 * picture on low-power devices and when `still`, and passes the pointer on.
 * `create` must be a stable function. Without WebGL it returns null and the CSS
 * ground behind the canvas remains.
 */
export function useFooterGround(
  create: (canvas: HTMLCanvasElement, readLayout: () => GroundLayout) => FooterGround | null,
  still: boolean,
) {
  const { ref, inView } = useInView<HTMLDivElement>({ rootMargin: "20px 0px" });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const groundRef = useRef<FooterGround | null>(null);
  const lowPower = useLowPower();
  const running = !still && !lowPower && inView;

  useEffect(() => {
    const canvas = canvasRef.current;
    const footer = canvas?.closest("footer");
    if (!canvas || !footer) return;
    const ground = create(canvas, () => readGroundLayout(footer));
    if (!ground) return;
    groundRef.current = ground;
    canvas.dataset.ready = "true";
    const onMove = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      ground.touch(e.clientX - box.left, e.clientY - box.top);
    };
    footer.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      footer.removeEventListener("pointermove", onMove);
      ground.dispose();
      groundRef.current = null;
    };
  }, [create]);

  useEffect(() => {
    groundRef.current?.setRunning(running);
  }, [running]);

  return { ref, canvasRef, running };
}
