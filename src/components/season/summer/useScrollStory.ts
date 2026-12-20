"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  chapterIndexFromProgress,
  interpolateSummerSky,
} from "@/lib/themes/summer-island-config";

export interface ScrollStoryState {
  storyRef: React.RefObject<HTMLElement | null>;
  heroRef: React.RefObject<HTMLDivElement | null>;
  progressRef: React.MutableRefObject<number>;
  chapter: 0 | 1 | 2;
  jumpToChapter: (index: 0 | 1 | 2) => void;
}

/**
 * Tracks scroll progress `P` (0..1) across the tall sticky hero wrapper using
 * a passive scroll listener coalesced in `requestAnimationFrame`.
 * Sky gradient stops and dune parallax are written directly as CSS variables
 * on the hero node (zero React re-renders per scroll frame).
 */
export function useScrollStory(reducedMotion: boolean): ScrollStoryState {
  const storyRef = useRef<HTMLElement | null>(null);
  const heroRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef(0);
  const chapterRef = useRef<0 | 1 | 2>(0);
  const [chapter, setChapter] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    let rafId: number | null = null;

    const applyProgress = () => {
      rafId = null;
      const storyEl = storyRef.current;
      const heroEl = heroRef.current;
      if (!storyEl || !heroEl) return;

      const total = Math.max(1, storyEl.offsetHeight - window.innerHeight);
      const rect = storyEl.getBoundingClientRect();
      const nextP = Math.min(1, Math.max(0, -rect.top / total));
      progressRef.current = nextP;

      const [g0, g1, g2, g3] = interpolateSummerSky(nextP);
      heroEl.style.setProperty("--sh-g0", g0);
      heroEl.style.setProperty("--sh-g1", g1);
      heroEl.style.setProperty("--sh-g2", g2);
      heroEl.style.setProperty("--sh-g3", g3);
      heroEl.style.setProperty("--sh-p", nextP.toFixed(3));

      const nextChapter = chapterIndexFromProgress(nextP);
      if (nextChapter !== chapterRef.current) {
        chapterRef.current = nextChapter;
        setChapter(nextChapter);
      }
    };

    const schedule = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(applyProgress);
    };

    applyProgress();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  const jumpToChapter = useCallback(
    (index: 0 | 1 | 2) => {
      const storyEl = storyRef.current;
      if (!storyEl) return;
      const total = Math.max(0, storyEl.offsetHeight - window.innerHeight);
      const targetTop = storyEl.offsetTop + ((index + 0.5) / 3) * total;
      window.scrollTo({
        top: targetTop,
        behavior: reducedMotion ? "auto" : "smooth",
      });
    },
    [reducedMotion],
  );

  return { storyRef, heroRef, progressRef, chapter, jumpToChapter };
}
