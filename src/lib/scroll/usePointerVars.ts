"use client";

import { useEffect, useRef } from "react";

/**
 * Tracks pointer position as `--ptr-x` / `--ptr-y` percentages on a hero element.
 * - ONE passive `pointermove` listener coalesced in `requestAnimationFrame`.
 * - Attached ONLY while the target element is visible (`IntersectionObserver`).
 * - Disabled for `pointer: coarse`, `prefers-reduced-motion: reduce`,
 *   `data-reduce-motion="true"`, and `data-reduce-effects="true"`.
 * - Fully cleaned up on unmount or disabled state.
 */
export function usePointerVars<T extends HTMLElement = HTMLElement>(enabled = true) {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el || typeof window === "undefined") return;

    const root = document.documentElement;
    const isReduced =
      root.dataset.reduceMotion === "true" ||
      root.dataset.reduceEffects === "true" ||
      (typeof window.matchMedia === "function" &&
        (window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
          window.matchMedia("(pointer: coarse)").matches));

    if (isReduced) return;

    let rafId: number | null = null;
    let listening = false;
    let lastX = 50;
    let lastY = 30;

    const flush = () => {
      rafId = null;
      const node = ref.current;
      if (!node) return;
      node.style.setProperty("--ptr-x", `${lastX.toFixed(1)}%`);
      node.style.setProperty("--ptr-y", `${lastY.toFixed(1)}%`);
    };

    const onPointerMove = (e: PointerEvent) => {
      const node = ref.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      lastX = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
      lastY = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
      if (rafId === null) {
        rafId = window.requestAnimationFrame(flush);
      }
    };

    const attach = () => {
      if (listening) return;
      listening = true;
      window.addEventListener("pointermove", onPointerMove, { passive: true });
    };

    const detach = () => {
      if (!listening) return;
      listening = false;
      window.removeEventListener("pointermove", onPointerMove);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver((entries) => {
        if (entries[0]?.isIntersecting) attach();
        else detach();
      });
      io.observe(el);
    } else {
      attach();
    }

    return () => {
      io?.disconnect();
      detach();
    };
  }, [enabled]);

  return ref;
}
