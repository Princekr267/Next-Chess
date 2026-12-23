"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import Link from "next/link";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import {
  computeIndicatorVars,
  measureItemRelativeToContainer,
} from "@/lib/sliding-indicator";

export type SlidingSelectorVariant = "segmented" | "chips" | "nav";

export interface SlidingSelectorOption<T extends string = string> {
  value: T;
  label: React.ReactNode;
  href?: string;
  onPointerDown?: () => void;
  onClick?: () => void;
  disabled?: boolean;
  ariaLabel?: string;
  title?: string;
  className?: string;
  activeClassName?: string;
  inactiveClassName?: string;
  style?: React.CSSProperties;
  activeStyle?: React.CSSProperties;
  inactiveStyle?: React.CSSProperties;
  indicatorTone?: "default" | "dark";
  suffix?: React.ReactNode;
  wrapperClassName?: string;
  testId?: string;
}

export interface UseSlidingIndicatorOptions {
  activeValue: string | null;
  depsKey?: string;
  reduceMotion?: boolean;
}

/**
 * Measures the active `[data-slide-active="true"]` option inside `containerRef`
 * and updates `--ind-x`, `--ind-y`, `--ind-w`, `--ind-h` directly on the DOM via
 * ResizeObserver (batched in rAF), window resize, and `document.fonts.ready`.
 * First paint sets position with transitions disabled so there is never a
 * slide-in from (0, 0).
 */
export function useSlidingIndicator({
  activeValue,
  depsKey = "",
  reduceMotion = false,
}: UseSlidingIndicatorOptions) {
  const containerRef = useRef<HTMLElement | null>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const wasActiveRef = useRef(false);
  const readyRafRef = useRef<number | null>(null);
  const resizeRafRef = useRef<number | null>(null);

  const measureAndApply = useCallback(() => {
    const container = containerRef.current;
    const indicator = indicatorRef.current;
    if (!container || !indicator) return;

    const activeEl =
      activeValue !== null
        ? container.querySelector<HTMLElement>('[data-slide-active="true"]')
        : null;

    if (!activeEl) {
      wasActiveRef.current = false;
      indicator.dataset.active = "false";
      return;
    }

    const metrics = measureItemRelativeToContainer(container, activeEl);
    const vars = computeIndicatorVars(metrics);
    for (const [prop, val] of Object.entries(vars)) {
      indicator.style.setProperty(prop, val);
    }
    const tone = activeEl.dataset.slideTone;
    if (tone && tone !== "default") {
      indicator.dataset.tone = tone;
    } else {
      delete indicator.dataset.tone;
    }

    const isBecomingActive = !wasActiveRef.current;
    wasActiveRef.current = true;

    if (isBecomingActive || reduceMotion) {
      if (readyRafRef.current !== null) {
        cancelAnimationFrame(readyRafRef.current);
        readyRafRef.current = null;
      }
      container.dataset.slideReady = "false";
      container.dataset.slidePositioned = "true";
      indicator.dataset.active = "true";

      if (!reduceMotion && typeof requestAnimationFrame === "function") {
        readyRafRef.current = requestAnimationFrame(() => {
          readyRafRef.current = null;
          if (containerRef.current) {
            containerRef.current.dataset.slideReady = "true";
          }
        });
      } else {
        container.dataset.slideReady = "true";
      }
    } else {
      container.dataset.slidePositioned = "true";
      container.dataset.slideReady = "true";
      indicator.dataset.active = "true";
    }
  }, [activeValue, reduceMotion]);

  useLayoutEffect(() => {
    measureAndApply();
  }, [measureAndApply, depsKey]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scheduleMeasure = () => {
      if (resizeRafRef.current !== null) {
        cancelAnimationFrame(resizeRafRef.current);
      }
      resizeRafRef.current = requestAnimationFrame(() => {
        resizeRafRef.current = null;
        measureAndApply();
      });
    };

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver === "function") {
      ro = new ResizeObserver(scheduleMeasure);
      ro.observe(container);
      container.querySelectorAll<HTMLElement>('[data-slide-item="true"]').forEach((item) => {
        ro?.observe(item);
      });
    }

    window.addEventListener("resize", scheduleMeasure, { passive: true });
    container.addEventListener("scroll", scheduleMeasure, { passive: true });

    let cancelled = false;
    const fontSet = typeof document !== "undefined" ? document.fonts : undefined;
    const onFontsDone = () => {
      if (!cancelled) scheduleMeasure();
    };
    if (fontSet?.ready && typeof fontSet.ready.then === "function") {
      void fontSet.ready.then(() => {
        if (!cancelled) {
          scheduleMeasure();
        }
      });
    }
    fontSet?.addEventListener?.("loadingdone", onFontsDone);

    return () => {
      cancelled = true;
      ro?.disconnect();
      fontSet?.removeEventListener?.("loadingdone", onFontsDone);
      window.removeEventListener("resize", scheduleMeasure);
      container.removeEventListener("scroll", scheduleMeasure);
      if (resizeRafRef.current !== null) {
        cancelAnimationFrame(resizeRafRef.current);
        resizeRafRef.current = null;
      }
      if (readyRafRef.current !== null) {
        cancelAnimationFrame(readyRafRef.current);
        readyRafRef.current = null;
      }
    };
  }, [measureAndApply]);

  return { containerRef, indicatorRef, measureAndApply };
}

interface SlidingSelectorProps<T extends string = string> {
  variant: SlidingSelectorVariant;
  options: readonly SlidingSelectorOption<T>[];
  value: T | null;
  onChange?: (value: T) => void;
  ariaLabel: string;
  className?: string;
  indicatorClassName?: string;
  roleOverride?: "radiogroup" | "tablist";
}

/**
 * Single reusable sliding current-selection indicator supporting `segmented`,
 * `chips` (1D/2D grids), and `nav` (Link tabs).
 * Never reads layout during render; renders an accessible radiogroup with
 * roving arrow-key focus for segmented/chips and `<Link aria-current="page">`
 * for `nav`.
 */
export function SlidingSelector<T extends string = string>({
  variant,
  options,
  value,
  onChange,
  ariaLabel,
  className = "",
  indicatorClassName = "",
  roleOverride,
}: SlidingSelectorProps<T>) {
  const { reduceMotion } = useReduceMotionPreference();
  const depsKey = options.map((o) => o.value).join("|");

  const { containerRef, indicatorRef } = useSlidingIndicator({
    activeValue: value,
    depsKey,
    reduceMotion,
  });

  const focusOptionByIndex = (index: number) => {
    const container = containerRef.current;
    if (!container) return;
    const buttons = container.querySelectorAll<HTMLElement>('[data-slide-item="true"]');
    buttons[index]?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (variant === "nav" || options.length === 0) return;

    const key = e.key;
    const isNext = key === "ArrowRight" || key === "ArrowDown";
    const isPrev = key === "ArrowLeft" || key === "ArrowUp";
    const isHome = key === "Home";
    const isEnd = key === "End";

    if (!isNext && !isPrev && !isHome && !isEnd) return;
    e.preventDefault();

    const enabledIndices: number[] = [];
    options.forEach((opt, i) => {
      if (!opt.disabled) enabledIndices.push(i);
    });
    if (enabledIndices.length === 0) return;

    const currentIdx = options.findIndex((opt) => opt.value === value);
    const enabledPos = enabledIndices.indexOf(currentIdx);

    let nextIndex: number;
    if (isHome) {
      nextIndex = enabledIndices[0];
    } else if (isEnd) {
      nextIndex = enabledIndices[enabledIndices.length - 1];
    } else if (isNext) {
      const nextPos = enabledPos === -1 ? 0 : (enabledPos + 1) % enabledIndices.length;
      nextIndex = enabledIndices[nextPos];
    } else {
      const prevPos =
        enabledPos <= 0 ? enabledIndices.length - 1 : enabledPos - 1;
      nextIndex = enabledIndices[prevPos];
    }

    const nextOption = options[nextIndex];
    if (nextOption) {
      focusOptionByIndex(nextIndex);
      onChange?.(nextOption.value);
    }
  };

  const isNav = variant === "nav";
  const groupRole = isNav ? undefined : (roleOverride ?? "radiogroup");
  const itemRole = isNav ? undefined : groupRole === "tablist" ? "tab" : "radio";
  const hasAnyActive = value !== null && options.some((o) => o.value === value);

  const innerContent = (
    <>
      <span
        ref={indicatorRef}
        aria-hidden="true"
        data-active="false"
        className={`sliding-indicator ${indicatorClassName}`}
      />

      {options.map((opt, idx) => {
        const isActive = value === opt.value;
        const baseFallbackActive = isActive ? (opt.activeClassName ?? "") : (opt.inactiveClassName ?? "");
        const itemClass = `relative z-1 ${opt.className ?? ""} ${baseFallbackActive}`.trim();
        const itemStyle = isActive
          ? (opt.activeStyle ?? opt.style)
          : (opt.inactiveStyle ?? opt.style);

        if (isNav) {
          return (
            <Link
              key={opt.value}
              href={opt.href ?? "#"}
              data-slide-item="true"
              data-slide-key={opt.value}
              data-slide-active={isActive ? "true" : "false"}
              aria-current={isActive ? "page" : undefined}
              aria-label={opt.ariaLabel}
              title={opt.title}
              data-testid={opt.testId}
              onPointerDown={opt.onPointerDown}
              onClick={opt.onClick}
              className={itemClass}
              style={itemStyle}
            >
              {opt.label}
            </Link>
          );
        }

        const isTabStop = isActive || (!hasAnyActive && idx === 0);
        const buttonEl = (
          <button
            key={opt.suffix ? undefined : opt.value}
            type="button"
            role={itemRole}
            aria-checked={itemRole === "radio" ? isActive : undefined}
            aria-selected={itemRole === "tab" ? isActive : undefined}
            tabIndex={isTabStop ? 0 : -1}
            disabled={opt.disabled}
            data-slide-item="true"
            data-slide-key={opt.value}
            data-slide-active={isActive ? "true" : "false"}
            data-slide-tone={opt.indicatorTone ?? "default"}
            aria-label={opt.ariaLabel}
            title={opt.title}
            data-testid={opt.testId}
            onPointerDown={opt.onPointerDown}
            onClick={() => {
              if (!opt.disabled) {
                opt.onClick?.();
                onChange?.(opt.value);
              }
            }}
            className={itemClass}
            style={itemStyle}
          >
            {opt.label}
          </button>
        );

        if (opt.suffix) {
          return (
            <div key={opt.value} className={opt.wrapperClassName ?? "inline-flex items-center"}>
              {buttonEl}
              {opt.suffix}
            </div>
          );
        }

        return buttonEl;
      })}
    </>
  );

  if (isNav) {
    return (
      <nav
        ref={containerRef}
        aria-label={ariaLabel}
        data-variant={variant}
        data-slide-positioned="false"
        data-slide-ready="false"
        data-reduce-motion={reduceMotion ? "true" : "false"}
        className={`sliding-selector relative ${className}`}
      >
        {innerContent}
      </nav>
    );
  }

  return (
    <div
      ref={(node) => {
        containerRef.current = node;
      }}
      role={groupRole}
      aria-label={ariaLabel}
      data-variant={variant}
      data-slide-positioned="false"
      data-slide-ready="false"
      data-reduce-motion={reduceMotion ? "true" : "false"}
      onKeyDown={handleKeyDown}
      className={`sliding-selector relative ${className}`}
    >
      {innerContent}
    </div>
  );
}
