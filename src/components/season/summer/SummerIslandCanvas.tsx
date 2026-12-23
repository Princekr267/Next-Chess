"use client";

import { useEffect, useRef, useState } from "react";
import { SUN_CHANGE_EVENT } from "@/lib/themes/sun";
import type { SummerIslandSceneHandle } from "@/lib/themes/summer-island-scene";

interface SummerIslandCanvasProps {
  progressRef: React.MutableRefObject<number>;
  reducedMotion: boolean;
}

function ChessboardFallbackIllustration() {
  return (
    <div className="summer-island-fallback" aria-hidden="true">
      <svg
        viewBox="0 0 420 260"
        className="w-full max-w-[420px] h-auto"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <polygon points="210,72 372,138 210,204 48,138" fill="var(--sh-dune)" opacity="0.55" />
        <polygon points="210,60 364,122 210,184 56,122" fill="var(--sh-teal)" />
        <polygon points="210,68 348,122 210,176 72,122" fill="var(--sh-sunwash)" />
        <polygon points="210,68 279,95 210,122 141,95" fill="var(--sh-teal)" opacity="0.82" />
        <polygon points="141,95 210,122 141,149 72,122" fill="var(--sh-teal)" opacity="0.82" />
        <polygon points="279,95 348,122 279,149 210,122" fill="var(--sh-teal)" opacity="0.82" />
        <polygon points="210,122 279,149 210,176 141,149" fill="var(--sh-teal)" opacity="0.82" />
      </svg>
    </div>
  );
}

/**
 * Lazy, StrictMode-safe WebGL host for the centered 3D Staunton chessboard scene.
 * Defers Three.js initialization with `requestIdleCallback` so hero copy paints first,
 * pauses rendering when scrolled offscreen or when the tab is hidden, handles
 * WebGL context loss cleanly, and falls back to an architectural SVG board.
 */
export function SummerIslandCanvas({
  progressRef,
  reducedMotion,
}: SummerIslandCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    let rafId: number | null = null;
    let idleHandle: number | null = null;
    let usedIdleCallback = false;
    let resizeObserver: ResizeObserver | null = null;
    let intersectionObserver: IntersectionObserver | null = null;
    let renderer: import("three").WebGLRenderer | null = null;
    let sceneHandle: SummerIslandSceneHandle | null = null;
    let onPointerMove: ((e: PointerEvent) => void) | null = null;
    let onContextLost: ((e: Event) => void) | null = null;
    let onSunChange: (() => void) | null = null;

    const cleanup = () => {
      cancelled = true;
      if (idleHandle !== null) {
        if (usedIdleCallback && typeof window.cancelIdleCallback === "function") {
          window.cancelIdleCallback(idleHandle);
        } else {
          window.clearTimeout(idleHandle);
        }
        idleHandle = null;
      }
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      if (onPointerMove) {
        window.removeEventListener("pointermove", onPointerMove);
      }
      if (onSunChange) {
        window.removeEventListener(SUN_CHANGE_EVENT, onSunChange);
      }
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
        const [THREE, sceneMod, sunCycleMod] = await Promise.all([
          import("three"),
          import("@/lib/themes/summer-island-scene"),
          import("@/lib/themes/sun-cycle"),
        ]);
        if (cancelled || !hostRef.current) return;

        const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        r.outputColorSpace = THREE.SRGBColorSpace;
        r.toneMapping = THREE.ACESFilmicToneMapping;
        r.toneMappingExposure = 0.98;
        r.shadowMap.enabled = true;
        r.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer = r;

        onContextLost = (e: Event) => {
          e.preventDefault();
          if (!cancelled) setFallback(true);
        };
        r.domElement.addEventListener("webglcontextlost", onContextLost);
        hostRef.current.appendChild(r.domElement);

        const handle = sceneMod.createSummerIslandScene(THREE);
        sceneHandle = handle;
        const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);

        let smoothP = progressRef.current;
        let px = 0;
        let py = 0;
        let tx = 0;
        let ty = 0;
        let isVisible = true;
        let pullback = 1;
        let lastTime = performance.now();
        let activeSun = sunCycleMod.resolveActiveSunCycle().palette;
        let lastPreviewPhase: number | null = null;
        const startTime = lastTime;

        const drawFrame = (elapsedSec: number, dtSec: number) => {
          px += (tx - px) * 0.05;
          py += (ty - py) * 0.05;
          const root = document.documentElement;
          const rawPhase = Number.parseFloat(root.style.getPropertyValue("--sun-phase"));
          if (
            Number.isFinite(rawPhase) &&
            root.dataset.sunNight !== "true" &&
            (lastPreviewPhase === null || Math.abs(rawPhase - lastPreviewPhase) > 0.002)
          ) {
            lastPreviewPhase = rawPhase;
            activeSun = sunCycleMod.sampleSunCycle(rawPhase);
          }
          const lowPower = root.dataset.reduceEffects === "true";
          handle.cam(camera, smoothP, pullback);
          handle.update(elapsedSec, dtSec, px, py, smoothP, reducedMotion, activeSun, lowPower);
          r.render(handle.scene, camera);
        };

        onSunChange = () => {
          const resolved = sunCycleMod.resolveActiveSunCycle();
          activeSun = resolved.palette;
          lastPreviewPhase = resolved.isNight ? null : resolved.phase;
          if (reducedMotion && !document.hidden) {
            drawFrame(0, 0);
          }
        };
        window.addEventListener(SUN_CHANGE_EVENT, onSunChange);

        const fit = () => {
          const el = hostRef.current;
          if (!el) return;
          const w = el.clientWidth;
          const h = el.clientHeight;
          if (!w || !h) return;
          r.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          pullback = Math.max(1, 1.15 / camera.aspect);
          smoothP = progressRef.current;
          drawFrame((performance.now() - startTime) / 1000, 0);
        };

        resizeObserver = new ResizeObserver(fit);
        resizeObserver.observe(hostRef.current);
        fit();

        if (!reducedMotion) {
          onPointerMove = (e: PointerEvent) => {
            tx = e.clientX / Math.max(1, window.innerWidth) - 0.5;
            ty = e.clientY / Math.max(1, window.innerHeight) - 0.5;
          };
          window.addEventListener("pointermove", onPointerMove, { passive: true });

          intersectionObserver = new IntersectionObserver((entries) => {
            isVisible = Boolean(entries[0]?.isIntersecting);
          });
          intersectionObserver.observe(hostRef.current);

          const loop = (now: number) => {
            if (cancelled) return;
            rafId = window.requestAnimationFrame(loop);
            const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
            lastTime = now;
            if (!isVisible || document.hidden) return;
            smoothP += (progressRef.current - smoothP) * 0.07;
            drawFrame((now - startTime) / 1000, dt);
          };
          rafId = window.requestAnimationFrame(loop);
        } else {
          // Under reduced motion, re-render only when user-driven scroll progress changes.
          let prevP = smoothP;
          const checkScroll = () => {
            if (cancelled) return;
            rafId = window.requestAnimationFrame(checkScroll);
            if (!document.hidden && Math.abs(progressRef.current - prevP) > 0.001) {
              prevP = progressRef.current;
              smoothP = prevP;
              drawFrame(0, 0);
            }
          };
          rafId = window.requestAnimationFrame(checkScroll);
        }
      } catch {
        if (!cancelled) {
          setFallback(true);
        }
      }
    };

    if (typeof window.requestIdleCallback === "function") {
      usedIdleCallback = true;
      idleHandle = window.requestIdleCallback(() => {
        void boot();
      });
    } else {
      usedIdleCallback = false;
      idleHandle = window.setTimeout(() => {
        void boot();
      }, 60);
    }

    return cleanup;
  }, [progressRef, reducedMotion]);

  if (fallback) {
    return <ChessboardFallbackIllustration />;
  }

  return (
    <div
      ref={hostRef}
      className="summer-canvas-host"
      role="img"
      aria-label="A centered 3D Staunton chessboard in warm summer sunlight. Scrolling orbits the board and plays an opening sequence."
    />
  );
}
