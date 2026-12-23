"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Lightweight IntersectionObserver hook for pausing decorative animations
 * offscreen and triggering one-shot scroll-in reveals.
 * Cleans up completely on unmount.
 */
export function useInView<T extends HTMLElement>(options?: {
  rootMargin?: string;
  threshold?: number;
}) {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(true);
  const [hasEntered, setHasEntered] = useState(false);

  const rootMargin = options?.rootMargin ?? "80px 0px";
  const threshold = options?.threshold ?? 0.05;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (typeof IntersectionObserver !== "function") {
      queueMicrotask(() => {
        setInView(true);
        setHasEntered(true);
      });
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const visible = entry.isIntersecting;
        setInView(visible);
        if (visible) {
          setHasEntered(true);
        }
      },
      { rootMargin, threshold },
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [rootMargin, threshold]);

  return { ref, inView, hasEntered };
}
