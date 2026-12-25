"use client";

import { useEffect, useRef } from "react";
import { useLowPower } from "@/components/themes/weather/useLowPower";
import { readGroundLayout, type GroundLayout } from "@/lib/themes/ground/ground-runner";
import { useInView } from "./useInView";

export interface FooterGround {
  setRunning: (running: boolean) => void;
  touch: (x: number, y: number) => void;
  /** For grounds that answer a click. They then follow the pointer above the footer's edge too. */
  press?: (x: number, y: number) => void;
  dispose: () => void;
}

/** Clicks on these have their own meaning. */
const CONTROLS = "a, button, input, select, textarea, label, summary, dialog, [role='button'], [role='dialog'], [role='tab'], [role='slider']";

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
    const pass = (e: MouseEvent, to: (x: number, y: number) => void) => {
      const box = canvas.getBoundingClientRect();
      if (e.clientY >= box.top) to(e.clientX - box.left, e.clientY - box.top);
    };
    const { press } = ground;
    const area: GlobalEventHandlers = press ? document : footer;
    const onMove = (e: PointerEvent) => pass(e, ground.touch);
    const onClick = (e: MouseEvent) => {
      if (press && !(e.target instanceof Element && e.target.closest(CONTROLS))) pass(e, press);
    };
    area.addEventListener("pointermove", onMove, { passive: true });
    area.addEventListener("click", onClick);
    return () => {
      area.removeEventListener("pointermove", onMove);
      area.removeEventListener("click", onClick);
      ground.dispose();
      groundRef.current = null;
    };
  }, [create]);

  useEffect(() => {
    groundRef.current?.setRunning(running);
  }, [running]);

  return { ref, canvasRef, running };
}
