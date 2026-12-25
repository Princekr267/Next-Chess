"use client";

import { useEffect, type RefObject } from "react";
import { createScrollMelody } from "@/lib/audio/scroll-melody";
import { storyScroll } from "@/lib/scroll/math";
import { useSound } from "./AudioProvider";

/** Plays the theme's melody while the pinned hero story is being scrolled. */
export function useHeroScrollSound(storyRef: RefObject<HTMLElement | null>): void {
  const { playScrollNote } = useSound();

  useEffect(() => {
    const melody = createScrollMelody();
    let rafId: number | null = null;
    const read = () => {
      rafId = null;
      const story = storyRef.current;
      if (!story) return;
      const { progress } = storyScroll(-story.getBoundingClientRect().top, story.offsetHeight, window.innerHeight);
      const note = melody.move(progress, performance.now());
      if (note) playScrollNote(note);
    };
    const onScroll = () => {
      rafId ??= window.requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
    };
  }, [playScrollNote, storyRef]);
}
