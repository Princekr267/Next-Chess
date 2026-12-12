"use client";

import { useEffect, useRef, useState } from "react";
import { useFestiveState } from "./useFestiveState";

const CONFETTI_DURATION_MS = 2000;
const CONFETTI_COUNT = 48;
const CONFETTI_COLORS = ["#f5e4b0", "#b0e5d0", "#e09090", "#e0dafc"] as const;

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vr: number;
}

/**
 * Seasonal canvas confetti burst (~2 s, once per win, off under reduced motion
 * and when festive mode is off or out of season).
 */
export function FestiveWinConfetti({ active }: { active: boolean }) {
  const { isMounted, isSeason, isEnabled } = useFestiveState();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hasFiredRef = useRef(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    queueMicrotask(sync);
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);

  useEffect(() => {
    if (!active) {
      hasFiredRef.current = false;
      return;
    }
    if (!isMounted || !isSeason || !isEnabled || reducedMotion) return;
    if (hasFiredRef.current) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    hasFiredRef.current = true;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pieces: ConfettiPiece[] = Array.from({ length: CONFETTI_COUNT }, (_, i) => ({
      x: width * (0.25 + Math.random() * 0.5),
      y: height * 0.32,
      vx: (Math.random() - 0.5) * 420,
      vy: -220 - Math.random() * 260,
      size: 5 + Math.random() * 4,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      rotation: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 8,
    }));

    const startTs = performance.now();
    let lastTs = startTs;
    let rafId: number | null = null;

    const tick = (ts: number) => {
      const elapsed = ts - startTs;
      if (elapsed >= CONFETTI_DURATION_MS) {
        ctx.clearRect(0, 0, width, height);
        rafId = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      const fade = Math.max(0, 1 - elapsed / CONFETTI_DURATION_MS);

      ctx.clearRect(0, 0, width, height);
      ctx.globalAlpha = fade;

      for (const p of pieces) {
        p.vy += 520 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.vr * dt;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, (p.size * 2) / 3);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [active, isMounted, isSeason, isEnabled, reducedMotion]);

  if (!active || !isMounted || !isSeason || !isEnabled || reducedMotion) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-[105] pointer-events-none"
    />
  );
}
