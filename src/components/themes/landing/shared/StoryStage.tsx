"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { chapterIndex } from "@/lib/scroll/math";

interface StoryStageProps {
  id?: string;
  /** Desktop tall scroll track height (e.g. "300vh"). Mobile uses `mobileHeight`. */
  height?: string;
  /** Shorter mobile height so touch users don't get stuck scrolling. */
  mobileHeight?: string;
  /** Target element id for the visible skip-to-next-section link. */
  skipTargetId: string;
  skipLabel?: string;
  className?: string;
  stageClassName?: string;
  ariaLabelledBy?: string;
  /** Optional callback fired only when chapter index changes (0, 1, or 2). */
  onChapterChange?: (chapter: 0 | 1 | 2) => void;
  /** Children receive no per-frame re-renders; consume `--story-p` CSS var instead. */
  children: ReactNode;
}

/**
 * Sticky scroll-story stage driven by one passive `scroll`/`resize` listener
 * coalesced in `requestAnimationFrame`, writing `--story-p` (0..1) and
 * `data-chapter` directly to DOM attributes (zero React re-renders per frame).
 * Under reduced motion / reduceEffects, renders statically at full visibility
 * with a visible skip link.
 */
export function StoryStage({
  id,
  height = "300vh",
  mobileHeight = "auto",
  skipTargetId,
  skipLabel = "Skip story",
  className = "",
  stageClassName = "",
  ariaLabelledBy,
  onChapterChange,
  children,
}: StoryStageProps) {
  const trackRef = useRef<HTMLElement | null>(null);
  const lastChapterRef = useRef<0 | 1 | 2>(0);
  const [chapter, setChapter] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    const el = trackRef.current;
    if (!el || typeof window === "undefined") return;

    const root = document.documentElement;
    const isReduced =
      root.dataset.reduceMotion === "true" ||
      root.dataset.reduceEffects === "true" ||
      (typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    if (isReduced) {
      el.style.setProperty("--story-p", "0");
      el.dataset.chapter = "0";
      return;
    }

    let rafId: number | null = null;

    const flush = () => {
      rafId = null;
      const node = trackRef.current;
      if (!node) return;
      const total = Math.max(1, node.offsetHeight - window.innerHeight);
      const rect = node.getBoundingClientRect();
      const nextP = Math.max(0, Math.min(1, -rect.top / total));
      node.style.setProperty("--story-p", nextP.toFixed(4));

      const nextChapter = chapterIndex(nextP);
      if (nextChapter !== lastChapterRef.current) {
        lastChapterRef.current = nextChapter;
        node.dataset.chapter = String(nextChapter);
        setChapter(nextChapter);
        onChapterChange?.(nextChapter);
      }
    };

    const schedule = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(flush);
    };

    flush();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [onChapterChange]);

  const handleSkip = () => {
    const target = document.getElementById(skipTargetId);
    if (!target) return;
    const reduced =
      document.documentElement.dataset.reduceMotion === "true" ||
      (typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  };

  return (
    <section
      id={id}
      ref={trackRef}
      data-chapter={String(chapter)}
      aria-labelledby={ariaLabelledBy}
      className={`story-stage-track relative w-full ${className}`}
      style={
        {
          "--story-height-desktop": height,
          "--story-height-mobile": mobileHeight,
          "--story-p": 0,
        } as CSSProperties
      }
    >
      <div className={`story-stage-sticky ${stageClassName}`}>
        <button
          type="button"
          onClick={handleSkip}
          className="story-skip-btn"
        >
          {skipLabel}
        </button>
        {children}
      </div>
    </section>
  );
}
