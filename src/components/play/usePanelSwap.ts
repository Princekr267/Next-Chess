"use client";

import { useCallback, useLayoutEffect, useRef } from "react";
import { isMotionAllowed } from "@/lib/motion";

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const LEAVE_MS = 170;
const RESIZE_MS = 420;
const ENTER_MS = 440;
/** Each section starts this much after the one before it. */
const STEP_MS = 45;
const MAX_STEPS = 5;
const TRAVEL_PX = 30;

/**
 * Hands one panel over to the next inside a surface that stays put: the old
 * content slides out the way you are going, the surface eases to its new
 * height, and the new sections follow one after another.
 *
 * Call `capture` right before the state change. Without it, or with motion
 * off, the panel simply changes.
 */
export function usePanelSwap(activeId: string | undefined) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  /** An empty layer React never fills; it holds the leaving copy. */
  const ghostRef = useRef<HTMLDivElement>(null);
  const pending = useRef<{ height: number; x: number; y: number } | null>(null);
  const running = useRef<Animation[]>([]);

  const settle = useCallback(() => {
    for (const animation of running.current) animation.cancel();
    running.current = [];
    ghostRef.current?.replaceChildren();
    if (surfaceRef.current) delete surfaceRef.current.dataset.swapping;
  }, []);

  const capture = useCallback(
    (direction: { x: number; y: number }) => {
      const surface = surfaceRef.current;
      const body = bodyRef.current;
      const ghost = ghostRef.current;
      if (!surface || !body || !ghost || !isMotionAllowed()) return;
      // Read first, so a quick second press carries on from the current height.
      const height = surface.offsetHeight;
      const copy = body.cloneNode(true) as HTMLElement;
      settle();
      for (const el of copy.querySelectorAll("[id], [name], [for]")) {
        el.removeAttribute("id");
        el.removeAttribute("name");
        el.removeAttribute("for");
      }
      ghost.replaceChildren(copy);
      pending.current = { height, ...direction };
    },
    [settle],
  );

  useLayoutEffect(() => {
    const from = pending.current;
    const surface = surfaceRef.current;
    const body = bodyRef.current;
    const ghost = ghostRef.current;
    pending.current = null;
    if (!from || !surface || !body || !ghost) return;

    const shift = (px: number) => `translate3d(${from.x * px}px, ${from.y * px}px, 0)`;
    const play = (el: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => {
      const animation = el.animate(frames, { easing: EASE, ...options });
      running.current.push(animation);
      return animation;
    };

    surface.dataset.swapping = "true";
    const to = surface.offsetHeight;
    play(ghost, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: shift(-TRAVEL_PX * 0.6) }], {
      duration: LEAVE_MS,
      easing: "cubic-bezier(0.4, 0, 1, 1)",
      fill: "forwards",
    });
    Array.from(body.children).forEach((section, i) => {
      play(section, [{ opacity: 0, transform: shift(TRAVEL_PX) }, { opacity: 1, transform: "none" }], {
        duration: ENTER_MS,
        delay: 70 + Math.min(i, MAX_STEPS) * STEP_MS,
        fill: "backwards",
      });
    });
    const resize = play(surface, [{ height: `${from.height}px` }, { height: `${to}px` }], { duration: RESIZE_MS });
    // `finished` rejects when a newer change cancels this one, which cleans up itself.
    resize.finished.then(
      () => {
        ghost.replaceChildren();
        delete surface.dataset.swapping;
      },
      () => {},
    );
  }, [activeId]);

  useLayoutEffect(() => settle, [settle]);

  return { surfaceRef, bodyRef, ghostRef, capture };
}
