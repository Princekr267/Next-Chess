"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { useLowPower } from "@/components/themes/weather/useLowPower";
import { useOsReducedMotion } from "@/components/themes/weather/useOsReducedMotion";
import { cloudTones } from "@/lib/themes/sky/cloud-field";
import type { CloudSprite } from "@/lib/themes/sky/cloud-sprites";
import { SolsticeGulls } from "./SolsticeGulls";
import "./solstice-sky.css";

interface CloudSpec {
  id: string;
  layer: "far" | "mid" | "near";
  /** Percent from the top of the sky. */
  top: number;
  /** Where along its crossing the cloud starts, 0..1. */
  at: number;
  sprite: number;
}

const CLOUDS: readonly CloudSpec[] = [
  { id: "d", layer: "far", top: 19, at: 0.5, sprite: 3 },
  { id: "e", layer: "far", top: 27, at: 0.86, sprite: 4 },
  { id: "c", layer: "mid", top: 11, at: 0.68, sprite: 2 },
  { id: "f", layer: "mid", top: 16, at: 0.12, sprite: 5 },
  { id: "a", layer: "near", top: 4, at: 0.3, sprite: 0 },
  { id: "b", layer: "near", top: 7, at: 0.88, sprite: 1 },
];

/** Repaint once the sun has moved this far; a full drag stays under 100 paints. */
const PHASE_STEP = 0.012;

/**
 * Cumulus clouds and passing gulls for every Solstice sky, behind the content.
 * Until the shapes are ready, or if canvas is missing, soft gradients stand in.
 * Reduced motion, reduced effects and low power keep still clouds and no birds.
 */
export function SolsticeSky({
  variant,
  reduceEffects,
}: {
  variant: "page" | "hero";
  reduceEffects: boolean;
}) {
  const { reduceMotion } = useReduceMotionPreference();
  const osReduced = useOsReducedMotion();
  const lowPower = useLowPower();
  const still = reduceMotion || osReduced || lowPower || reduceEffects;
  const skyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sky = skyRef.current;
    if (!sky) return;
    const root = document.documentElement;
    let observer: MutationObserver | null = null;
    let cancelled = false;

    void import("@/lib/themes/sky/cloud-sprites")
      .then(async ({ loadCloudSprites, paintCloud }) => {
        if (cancelled) return;
        const ready: CloudSprite[] = [];
        let paintedPhase = NaN;
        let paintedNight = false;
        const repaint = (force: boolean) => {
          const read = Number.parseFloat(root.style.getPropertyValue("--sun-phase"));
          const phase = Number.isFinite(read) ? read : 0.5;
          const night = root.dataset.sunNight === "true";
          const moved = night !== paintedNight || !(Math.abs(phase - paintedPhase) < PHASE_STEP);
          if (!moved && !force) return;
          paintedPhase = phase;
          paintedNight = night;
          const tones = cloudTones(phase, night);
          for (const canvas of sky.querySelectorAll<HTMLCanvasElement>("canvas")) {
            const sprite = ready[Number(canvas.dataset.sprite)];
            if (!sprite) continue;
            paintCloud(canvas, sprite, tones, phase);
            canvas.dataset.ready = "true";
          }
        };
        observer = new MutationObserver(() => repaint(false));
        observer.observe(root, { attributes: true, attributeFilter: ["style", "data-sun-night"] });
        for (const sprite of loadCloudSprites()) {
          ready.push(await sprite);
          if (cancelled) break;
          repaint(true);
        }
        if (cancelled) observer.disconnect();
      })
      .catch(() => {
        // The gradient clouds stay.
      });

    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, []);

  return (
    <div
      ref={skyRef}
      aria-hidden="true"
      data-testid="solstice-sky"
      data-variant={variant}
      data-still={still ? "true" : "false"}
      className="solstice-sky"
    >
      {CLOUDS.map((cloud) => (
        <canvas
          key={cloud.id}
          data-testid={`summer-cloud-${cloud.id}`}
          data-sprite={cloud.sprite}
          data-layer={cloud.layer}
          className="solstice-cloud"
          style={{ "--cloud-top": `${cloud.top}%`, "--cloud-at": cloud.at } as CSSProperties}
        />
      ))}
      {!still && <SolsticeGulls />}
    </div>
  );
}
