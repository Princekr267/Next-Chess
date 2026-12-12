"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useFestiveState } from "./useFestiveState";

const BULB_CLASSES = ["festive-bulb-red", "festive-bulb-teal", "festive-bulb-gold"] as const;
const BULB_COUNT = 18;
const MOBILE_MAX_FLAKES = 28;
const DESKTOP_MAX_FLAKES = 60;

interface Snowflake {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  r: number; // radius in CSS px
  speedY: number; // normalized height per second
  driftX: number; // normalized width per second
  alpha: number;
}

function createFlakes(count: number): Snowflake[] {
  const flakes: Snowflake[] = [];
  for (let i = 0; i < count; i += 1) {
    flakes.push({
      x: Math.random(),
      y: Math.random(),
      r: 1.4 + Math.random() * 2.2,
      speedY: 0.04 + Math.random() * 0.06,
      driftX: (Math.random() - 0.5) * 0.018,
      alpha: 0.35 + Math.random() * 0.45,
    });
  }
  return flakes;
}

/**
 * Seasonal overlay mounted once in RootLayout.
 * - Renders nothing on server / before mount (zero hydration mismatch).
 * - Sits at z-30 (below Nav z-50, setup dialog z-90, FocusLayout z-100, modals & toasts).
 * - pointer-events: none on all festive elements.
 * - Snowfall canvas is OFF on /play, in Focus mode, and under prefers-reduced-motion.
 */
export function FestiveLayer() {
  const pathname = usePathname();
  const { isMounted, isSeason, isEnabled } = useFestiveState();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    queueMicrotask(sync);
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);

  const isPlayRoute = pathname?.startsWith("/play") ?? false;
  const shouldShow = isMounted && isSeason && isEnabled;
  const shouldSnow = shouldShow && !isPlayRoute && !reducedMotion;

  useEffect(() => {
    if (!shouldSnow) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let flakes = createFlakes(width < 768 ? MOBILE_MAX_FLAKES : DESKTOP_MAX_FLAKES);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = width < 768 ? MOBILE_MAX_FLAKES : DESKTOP_MAX_FLAKES;
      if (flakes.length > targetCount) {
        flakes = flakes.slice(0, targetCount);
      } else if (flakes.length < targetCount) {
        flakes = [...flakes, ...createFlakes(targetCount - flakes.length)];
      }
    };

    resize();
    window.addEventListener("resize", resize);

    let rafId: number | null = null;
    let lastTs = performance.now();

    const tick = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "rgba(253, 243, 227, 0.85)"; // warm cream (--base-text-light)

      for (const f of flakes) {
        f.y += f.speedY * dt;
        f.x += f.driftX * dt;
        if (f.y > 1.02) {
          f.y = -0.02;
          f.x = Math.random();
        }
        if (f.x > 1.02) f.x = -0.02;
        if (f.x < -0.02) f.x = 1.02;

        ctx.globalAlpha = f.alpha;
        ctx.beginPath();
        ctx.arc(f.x * width, f.y * height, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (!document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };

    const startLoop = () => {
      if (rafId !== null || document.hidden) return;
      lastTs = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        startLoop();
      }
    };

    startLoop();
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [shouldSnow]);

  if (!shouldShow) return null;

  return (
    <>
      {/* Top string lights: z-30 sits below Nav (z-50) and overlays (z-90..130) */}
      <div
        aria-hidden="true"
        className="fixed top-0 inset-x-0 z-30 pointer-events-none h-5 overflow-hidden flex items-start justify-between px-3 sm:px-6"
      >
        <div
          className="absolute top-0.5 inset-x-0 h-px opacity-40"
          style={{ backgroundColor: "var(--base-dark-border)" }}
        />
        {Array.from({ length: BULB_COUNT }).map((_, i) => (
          <span
            key={i}
            className={`festive-bulb ${BULB_CLASSES[i % BULB_CLASSES.length]} ${
              i >= 10 ? "hidden sm:inline-block" : "inline-block"
            }`}
            style={{ animationDelay: `${(i % 6) * 0.4}s` }}
          />
        ))}
      </div>

      {shouldSnow && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          data-testid="festive-snow-canvas"
          className="fixed inset-0 z-30 pointer-events-none"
        />
      )}
    </>
  );
}
