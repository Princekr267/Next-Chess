"use client";

import Link from "next/link";
import { Search } from "lucide-react";
import { DaylightControl } from "@/components/themes/DaylightControl";
import { SolsticeHeroSun } from "@/components/themes/solstice/SolsticeSunArt";
import { SolsticeSky } from "@/components/themes/solstice/SolsticeSky";
import { useThemeOptional } from "@/components/themes/ThemeProvider";
import { STORY_CHAPTERS } from "./config";
import { SummerIslandCanvas } from "./SummerIslandCanvas";
import { useScrollStory } from "./useScrollStory";

interface SummerHeroProps {
  query: string;
  onQueryChange: (next: string) => void;
  onSearchSubmit: () => void;
  reducedMotion: boolean;
}

/**
 * Full-bleed scroll-driven Summer chess hero (no outer frame box).
 * The sculpted 3D Staunton chessboard sits dead-center across the entire viewport;
 * chapter headlines float cleanly in the upper band and controls in the lower band.
 */
export function SummerHero({
  query,
  onQueryChange,
  onSearchSubmit,
  reducedMotion,
}: SummerHeroProps) {
  const { storyRef, heroRef, progressRef, exitRef, chapter, jumpToChapter } =
    useScrollStory(reducedMotion);

  const reduceEffects = Boolean(useThemeOptional()?.reduceEffects);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchSubmit();
  };

  return (
    <section
      ref={storyRef}
      className="summer-story"
      aria-label="Summer chess showcase"
    >
      <div ref={heroRef} className="summer-scene">
        {/* One fixed sky behind the hero and the sections below it */}
        <div className="summer-world" aria-hidden="true">
          <SolsticeHeroSun />
          {/* Same clouds and gulls as every other page, behind the 3D canvas */}
          <SolsticeSky variant="hero" reduceEffects={reduceEffects} />

          {/* Gentle horizon dunes spanning full viewport width */}
          <svg
            className="summer-dunes"
            viewBox="0 0 1440 240"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="summer-dune-1" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--sh-sunwash)" stopOpacity="0.88" />
                <stop offset="1" stopColor="var(--sh-dune)" stopOpacity="0.96" />
              </linearGradient>
              <linearGradient id="summer-dune-2" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--sh-dune)" stopOpacity="0.9" />
                <stop offset="1" stopColor="var(--sand-dune)" />
              </linearGradient>
            </defs>
            <path
              d="M0 112C280 76 520 148 820 108S1220 74 1440 118V240H0Z"
              fill="url(#summer-dune-1)"
            />
            <path
              d="M0 164C320 132 580 198 900 160S1260 140 1440 174V240H0Z"
              fill="url(#summer-dune-2)"
            />
          </svg>
          <div className="summer-world-haze" />
        </div>

        <div className="summer-pin">
          <div className="summer-stage">
          {/* Full-bleed centered 3D Staunton chessboard stage */}
          <div className="summer-stage-full">
            <SummerIslandCanvas
              progressRef={progressRef}
              exitRef={exitRef}
              reducedMotion={reducedMotion}
            />
          </div>

          {/* Editorial overlay: headline above the board, primary control below */}
          <div className="summer-overlay">
            <div className="summer-overlay-top">
              {STORY_CHAPTERS.map((item, idx) => {
                const isActive = chapter === idx;
                return (
                  <div
                    key={item.id}
                    className={`summer-chapter${isActive ? " is-active" : ""}`}
                    aria-hidden={!isActive}
                  >
                    {idx === 0 ? (
                      <>
                        <h1 className="summer-hero-h1">
                          <span className="summer-line">
                            <span>
                              Hello Summer, Time to <strong>Play.</strong>
                            </span>
                          </span>
                        </h1>
                        <p className="summer-lead">{item.lead}</p>
                      </>
                    ) : (
                      <>
                        <h2 className="summer-hero-h2">{item.headline}</h2>
                        <p className="summer-lead">{item.lead}</p>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="summer-overlay-bottom">
              {STORY_CHAPTERS.map((item, idx) => {
                const isActive = chapter === idx;
                return (
                  <div
                    key={`${item.id}-ctrl`}
                    className={`summer-chapter-ctrl${isActive ? " is-active" : ""}`}
                    aria-hidden={!isActive}
                  >
                    {idx === 0 ? (
                      <form className="summer-find" onSubmit={handleSubmit} role="search">
                        <button
                          type="submit"
                          className="summer-find-btn"
                          aria-label="Find a game"
                        >
                          <Search className="w-[18px] h-[18px]" strokeWidth={2.2} aria-hidden="true" />
                        </button>
                        <input
                          type="search"
                          value={query}
                          onChange={(e) => onQueryChange(e.target.value)}
                          placeholder="Find a bot, local board, or duel"
                          aria-label="Find a bot, local board, or duel"
                          autoComplete="off"
                          className="summer-find-input"
                          tabIndex={isActive ? 0 : -1}
                        />
                      </form>
                    ) : item.ctaHref && item.ctaLabel ? (
                      <Link
                        href={item.ctaHref}
                        className="summer-action-btn"
                        tabIndex={isActive ? 0 : -1}
                      >
                        {item.ctaLabel}
                      </Link>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right-edge chapter indicator pills (no frame box around them) */}
          <div className="summer-dots" role="tablist" aria-label="Story chapters">
            {STORY_CHAPTERS.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={chapter === idx}
                aria-label={item.label}
                className="summer-dot-btn"
                onClick={() => jumpToChapter(idx as 0 | 1 | 2)}
              >
                <span className="summer-dot-pill" aria-hidden="true" />
              </button>
            ))}
          </div>

          <DaylightControl />
        </div>
      </div>
      </div>
    </section>
  );
}
