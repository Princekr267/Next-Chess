"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { storyScroll, storyTrack } from "@/lib/scroll/math";
import { mountSmoothStory } from "@/lib/scroll/smooth-story";
import {
  chapterIndexFromProgress,
  interpolateSummerSky,
} from "@/lib/themes/summer-island-config";

export interface ScrollStoryState {
  storyRef: React.RefObject<HTMLElement | null>;
  heroRef: React.RefObject<HTMLDivElement | null>;
  progressRef: React.MutableRefObject<number>;
  /** 0..1 while the hero hands over to the playable board. */
  exitRef: React.MutableRefObject<number>;
  chapter: 0 | 1 | 2;
  jumpToChapter: (index: 0 | 1 | 2) => void;
}

/**
 * Tracks eased scroll progress `P` (0..1) across the tall sticky hero wrapper.
 * Sky gradient stops and dune parallax are written directly as CSS variables
 * on the story's scene node (zero React re-renders per scroll frame).
 */
export function useScrollStory(reducedMotion: boolean): ScrollStoryState {
  const storyRef = useRef<HTMLElement | null>(null);
  const heroRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef(0);
  const exitRef = useRef(0);
  const chapterRef = useRef<0 | 1 | 2>(0);
  const [chapter, setChapter] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    let shownStep = -1;
    let shownDrop = "";
    const dunes = heroRef.current?.querySelector<SVGElement>(".summer-dunes");
    return mountSmoothStory({
      instant: reducedMotion,
      read: () => {
        const storyEl = storyRef.current;
        if (!storyEl) return null;
        return storyScroll(-storyEl.getBoundingClientRect().top, storyEl.offsetHeight, window.innerHeight);
      },
      write: ({ progress, exit }) => {
        const heroEl = heroRef.current;
        if (!heroEl) return;
        progressRef.current = progress;
        exitRef.current = exit;

        // The sky fills the screen, so repaint it only on a visible change.
        const step = Math.round(progress * 60);
        if (step !== shownStep) {
          shownStep = step;
          const [g0, g1, g2, g3] = interpolateSummerSky(step / 60);
          heroEl.style.setProperty("--sh-g0", g0);
          heroEl.style.setProperty("--sh-g1", g1);
          heroEl.style.setProperty("--sh-g2", g2);
          heroEl.style.setProperty("--sh-g3", g3);
        }
        // Every move redraws the dunes, so they go two pixels at a time and CSS eases between.
        const drop = `translate3d(0px, ${Math.round(progress * 14) * 2}px, 0px)`;
        if (dunes && drop !== shownDrop) {
          shownDrop = drop;
          dunes.style.transform = drop;
        }
        heroEl.style.setProperty("--sp-exit", exit.toFixed(4));
        heroEl.dataset.exiting = exit > 0.16 ? "true" : "false";

        const nextChapter = chapterIndexFromProgress(progress);
        if (nextChapter !== chapterRef.current) {
          chapterRef.current = nextChapter;
          setChapter(nextChapter);
        }
      },
    });
  }, [reducedMotion]);

  const jumpToChapter = useCallback(
    (index: 0 | 1 | 2) => {
      const storyEl = storyRef.current;
      if (!storyEl) return;
      const total = storyTrack(storyEl.offsetHeight, window.innerHeight);
      const targetTop = storyEl.offsetTop + ((index + 0.5) / 3) * total;
      window.scrollTo({
        top: targetTop,
        behavior: reducedMotion ? "auto" : "smooth",
      });
    },
    [reducedMotion],
  );

  return { storyRef, heroRef, progressRef, exitRef, chapter, jumpToChapter };
}
