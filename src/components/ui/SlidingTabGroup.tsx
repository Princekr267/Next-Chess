"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef } from "react";

export type SlidingTabVariant = "clay" | "nav" | "chips";

interface SlidingTabGroupProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  activeKey: string | null;
  layoutKey?: string | number;
  variant?: SlidingTabVariant;
  children: React.ReactNode;
}

/**
 * Wraps a single-select tab/segment/nav group and smoothly glides one
 * behind-the-text highlight pill via CSS transform & dimensions (zero React
 * re-renders on resize, no-op fallback in jsdom when offsetWidth === 0).
 */
export function SlidingTabGroup({
  activeKey,
  layoutKey,
  variant = "clay",
  className = "",
  children,
  ...rest
}: SlidingTabGroupProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);

  const measure = useCallback(() => {
    const container = containerRef.current;
    const pill = pillRef.current;
    if (!container || !pill) return;

    const target = activeKey
      ? Array.from(container.querySelectorAll<HTMLElement>("[data-slide-key]")).find(
          (el) => el.dataset.slideKey === activeKey,
        )
      : null;

    if (!target || target.offsetWidth === 0 || target.offsetHeight === 0) {
      container.removeAttribute("data-slide-positioned");
      pill.dataset.active = "false";
      return;
    }

    const cRect = container.getBoundingClientRect();
    const tRect = target.getBoundingClientRect();
    const x =
      cRect.width > 0 ? tRect.left - cRect.left + container.scrollLeft : target.offsetLeft;
    const y = cRect.height > 0 ? tRect.top - cRect.top + container.scrollTop : target.offsetTop;
    const w = cRect.width > 0 ? tRect.width : target.offsetWidth;
    const h = cRect.height > 0 ? tRect.height : target.offsetHeight;

    container.style.setProperty("--ind-x", `${Math.round(x * 10) / 10}px`);
    container.style.setProperty("--ind-y", `${Math.round(y * 10) / 10}px`);
    container.style.setProperty("--ind-w", `${Math.round(w * 10) / 10}px`);
    container.style.setProperty("--ind-h", `${Math.round(h * 10) / 10}px`);
    container.dataset.slidePositioned = "true";
    pill.dataset.active = "true";

    if (container.dataset.slideReady !== "true") {
      requestAnimationFrame(() => {
        if (containerRef.current) {
          containerRef.current.dataset.slideReady = "true";
        }
      });
    }
  }, [activeKey]);

  useLayoutEffect(() => {
    measure();
  }, [measure, layoutKey]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let rafId = 0;
    const scheduleMeasure = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measure);
    };

    const ro =
      typeof ResizeObserver === "function" ? new ResizeObserver(scheduleMeasure) : null;
    if (ro) {
      ro.observe(container);
      container
        .querySelectorAll<HTMLElement>("[data-slide-key]")
        .forEach((el) => ro.observe(el));
    }

    window.addEventListener("resize", scheduleMeasure);
    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready.then(scheduleMeasure).catch(() => {});
    }

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener("resize", scheduleMeasure);
    };
  }, [measure, layoutKey]);

  return (
    <div
      ref={containerRef}
      data-slide-variant={variant}
      className={`clay-sliding-group relative ${className}`}
      {...rest}
    >
      <span ref={pillRef} aria-hidden="true" className="clay-slide-pill" data-active="false" />
      {children}
    </div>
  );
}
