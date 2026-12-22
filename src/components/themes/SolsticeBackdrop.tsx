"use client";

import { useEffect, useRef, useState } from "react";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { readBrowserPowerSignals, resolvePowerTier } from "@/lib/themes/power-tier";
import type { SolsticeBeachSceneHandle } from "@/lib/themes/solstice-beach-scene";
import { SUN_CHANGE_EVENT } from "@/lib/themes/sun";
import { useThemeOptional } from "./ThemeProvider";

/**
 * Fixed full-viewport Solstice backdrop behind ALL Solstice content:
 * - Sky gradient driven live by `--sun-cycle-*` CSS vars
 * - Lazy Three.js shore canvas (`30 fps max`, `DPR <= 1.5`) with GLSL water,
 *   foam line, wet sand, 8-gore striped parasol, and slatted loungers
 * - Calm `/play` mode: slow water, zero foreground props, freezes after ~3s
 * - Reduced-motion = single still frame; low-power / WebGL-loss = SVG shore fallback
 */
export function SolsticeBackdrop({ isPlayRoute = false }: { isPlayRoute?: boolean }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const { reduceMotion } = useReduceMotionPreference();
  const theme = useThemeOptional();
  const [fallback, setFallback] = useState(false);

  const reduced = Boolean(reduceMotion || theme?.reduceEffects);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    let rafId: number | null = null;
    let renderer: import("three").WebGLRenderer | null = null;
    let sceneHandle: SolsticeBeachSceneHandle | null = null;
    let ro: ResizeObserver | null = null;
    let onScroll: (() => void) | null = null;
    let onContextLost: ((e: Event) => void) | null = null;
    let onSunChange: (() => void) | null = null;

    const cleanup = () => {
      cancelled = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      if (onScroll) window.removeEventListener("scroll", onScroll);
      if (onSunChange) window.removeEventListener(SUN_CHANGE_EVENT, onSunChange);
      if (renderer && onContextLost) {
        renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      }
      sceneHandle?.dispose();
      sceneHandle = null;
      if (renderer) {
        renderer.domElement.remove();
        renderer.dispose();
        renderer = null;
      }
    };

    const boot = async () => {
      try {
        const power = resolvePowerTier(
          readBrowserPowerSignals({ reduceMotion: reduced }),
        );
        if (power.useSvgFallback) {
          if (!cancelled) setFallback(true);
          return;
        }

        const [THREE, beachMod, sunCycleMod, sunMod] = await Promise.all([
          import("three"),
          import("@/lib/themes/solstice-beach-scene"),
          import("@/lib/themes/sun-cycle"),
          import("@/lib/themes/sun"),
        ]);
        if (cancelled || !hostRef.current) return;

        const r = new THREE.WebGLRenderer({ antialias: power.tier === "high", alpha: true });
        r.setPixelRatio(Math.min(window.devicePixelRatio || 1, Math.min(1.5, power.maxDpr)));
        r.outputColorSpace = THREE.SRGBColorSpace;
        r.toneMapping = THREE.ACESFilmicToneMapping;
        r.toneMappingExposure = 1.0;
        renderer = r;

        onContextLost = (e: Event) => {
          e.preventDefault();
          if (!cancelled) setFallback(true);
        };
        r.domElement.addEventListener("webglcontextlost", onContextLost);
        hostRef.current.appendChild(r.domElement);

        const readPalette = () => {
          const isNight = document.documentElement.dataset.sunNight === "true";
          if (isNight) return sunCycleMod.NIGHT_CYCLE_PALETTE;
          const prefs = sunMod.readSunPreferences();
          const phase =
            prefs.mode === "live" ? sunMod.sunPhaseFromDate(new Date()).phase : prefs.phase;
          return sunCycleMod.sampleSunCycle(phase);
        };

        let activeSun = readPalette();
        const handle = beachMod.createSolsticeBeachScene(THREE, activeSun, {
          calmPlay: isPlayRoute,
        });
        sceneHandle = handle;

        const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 40);
        camera.position.set(0, 1.45, 7.6);
        camera.lookAt(0, -1.15, 0);

        let scrollParallax = 0;
        const syncScroll = () => {
          const maxS = Math.max(1, window.innerHeight * 2);
          scrollParallax = Math.min(1, Math.max(0, window.scrollY / maxS));
        };
        onScroll = syncScroll;
        syncScroll();
        window.addEventListener("scroll", onScroll, { passive: true });

        const fit = () => {
          const el = hostRef.current;
          if (!el) return;
          const w = el.clientWidth;
          const h = el.clientHeight;
          if (!w || !h) return;
          r.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          handle.update(0, activeSun, {
            reducedMotion: reduced,
            calmPlay: isPlayRoute,
            scrollParallax,
          });
          r.render(handle.scene, camera);
        };

        ro = new ResizeObserver(fit);
        ro.observe(hostRef.current);
        fit();

        onSunChange = () => {
          activeSun = readPalette();
          if (reduced) {
            handle.update(0, activeSun, {
              reducedMotion: true,
              calmPlay: isPlayRoute,
              scrollParallax,
            });
            r.render(handle.scene, camera);
          }
        };
        window.addEventListener(SUN_CHANGE_EVENT, onSunChange);

        if (!reduced) {
          const start = performance.now();
          let lastDraw = 0;
          const minIntervalMs = 1000 / 30; // 30 fps max cap
          const loop = (now: number) => {
            if (cancelled) return;
            const elapsedSec = (now - start) / 1000;
            // Freeze calm /play shore after ~3s
            if (isPlayRoute && elapsedSec > 3.2) return;
            rafId = window.requestAnimationFrame(loop);
            if (document.hidden || now - lastDraw < minIntervalMs) return;
            lastDraw = now;
            handle.update(elapsedSec, activeSun, {
              reducedMotion: false,
              calmPlay: isPlayRoute,
              scrollParallax,
            });
            r.render(handle.scene, camera);
          };
          rafId = window.requestAnimationFrame(loop);
        }
      } catch {
        if (!cancelled) setFallback(true);
      }
    };

    void boot();
    return cleanup;
  }, [isPlayRoute, reduced]);

  return (
    <div
      aria-hidden="true"
      data-testid="solstice-backdrop"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
      style={{
        background:
          "linear-gradient(168deg, var(--sun-cycle-sky-top, var(--surface-canvas-top)) 0%, var(--sun-cycle-sky-mid, var(--surface-canvas-top)) 38%, var(--sun-cycle-sky-bottom, var(--surface-canvas-bottom)) 72%, var(--sun-cycle-wash, var(--surface-canvas-bottom)) 100%)",
      }}
    >
      {fallback ? (
        <svg
          viewBox="0 0 1440 260"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-0 w-full h-[26vh]"
          fill="none"
        >
          <rect x="0" y="0" width="1440" height="120" fill="var(--sun-cycle-water-deep)" fillOpacity="0.45" />
          <path
            d="M0 112 Q360 88 720 112 T1440 108 L1440 260 L0 260 Z"
            fill="var(--sun-cycle-water-shallow)"
            fillOpacity="0.52"
          />
          <path
            d="M0 148 Q420 124 840 152 T1440 142 L1440 260 L0 260 Z"
            fill="var(--sun-cycle-dune-bottom)"
          />
        </svg>
      ) : (
        <div
          ref={hostRef}
          className="absolute inset-x-0 bottom-0 h-[36vh] sm:h-[42vh] min-h-[200px]"
        />
      )}
    </div>
  );
}
