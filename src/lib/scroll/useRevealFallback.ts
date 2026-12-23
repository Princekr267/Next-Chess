"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Progressive-enhancement fallback for browsers lacking native CSS Scroll-Driven
 * Animations (`(animation-timeline: view()) and (animation-range: entry)`).
 * - Adds `data-revealed="true"` once when entering viewport.
 * - Immediately reveals under reduced motion / reduceEffects (never leaves content hidden).
 * - Zero scroll listeners, zero per-frame JS.
 */
export function useRevealFallback<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T | null>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const root = document.documentElement;
    const reduced =
      root.dataset.reduceMotion === "true" ||
      root.dataset.reduceEffects === "true" ||
      (typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    const hasNativeScrollTimeline =
      typeof CSS !== "undefined" &&
      typeof CSS.supports === "function" &&
      CSS.supports("(animation-timeline: view()) and (animation-range: entry)");

    if (reduced || hasNativeScrollTimeline || typeof IntersectionObserver === "undefined") {
      queueMicrotask(() => setRevealed(true));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRevealed(true);
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return { ref, revealed };
}
