"use client";

import { useId, type ReactNode } from "react";
import { useThemeOptional } from "../ThemeProvider";
import { CardBackDecor, CardFrontDecor, type CardDecorSize } from "./CardDecor";
import "./theme-card.css";

/**
 * A card dressed for the current season: snow and icicles in Frost, wet leaves
 * in Verdant, palms and surf in Solstice, brass and lamplight in Hearth.
 * The scenery is decorative, static and never takes clicks.
 */
export function ThemeCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className="theme-card">
      <ThemeCardScenery size="card">
        <div className={`theme-card-surface camp-card-canvas ${className}`}>{children}</div>
      </ThemeCardScenery>
    </div>
  );
}

/** The same scenery around a surface the caller draws. */
export function ThemeCardScenery({ size, children }: { size: CardDecorSize; children: ReactNode }) {
  const idPrefix = useId();
  const theme = useThemeOptional();
  const themeId = theme?.isMounted ? theme.themeId : "classic";
  return (
    <>
      <div aria-hidden="true" className="theme-card-back" data-size={size}>
        <CardBackDecor themeId={themeId} />
      </div>
      {children}
      <div aria-hidden="true" className="theme-card-front" data-size={size} data-decor={themeId}>
        <CardFrontDecor themeId={themeId} size={size} idPrefix={idPrefix} />
      </div>
    </>
  );
}

/** Centres one card on the page, clear of the nav. */
export function ThemeCardPage({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[calc(100vh-120px)] items-center justify-center px-5 py-14">
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
