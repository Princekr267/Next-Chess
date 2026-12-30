"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowRight } from "lucide-react";
import { chapterIndex, storyScroll, storyTrack } from "@/lib/scroll/math";
import { followShare, mountSmoothStory } from "@/lib/scroll/smooth-story";
import { createFrameGate } from "@/lib/themes/frame-gate";
import {
  POWER_TIER_THRESHOLDS,
  readBrowserPowerSignals,
  resolvePowerTier,
} from "@/lib/themes/power-tier";
import { getThemeDefinition } from "@/lib/themes/registry";
import {
  SPATIAL_THEME_PRESETS,
  type SpatialThemeId,
} from "@/lib/themes/spatial-chess-presets";
import {
  interpolatePresetBg,
  type SpatialChessSceneHandle,
} from "@/lib/themes/spatial-chess-scene";
import "./spatial-hero.css";

const BACKDROP_STEPS = 16;

interface SpatialChessHeroProps {
  themeId: SpatialThemeId;
  reducedMotion: boolean;
  boardSectionId: string;
  /** Scenery behind the board. It stays put while the whole page scrolls. */
  stageBackdrop?: React.ReactNode;
  stageOverlay?: React.ReactNode;
}

function SpatialFallbackSvg() {
  return (
    <div
      className="absolute inset-0 flex items-center justify-center p-6 pointer-events-none"
      aria-hidden="true"
    >
      <svg viewBox="0 0 420 260" className="w-full max-w-[420px] h-auto" fill="none">
        <polygon points="210,72 372,138 210,204 48,138" fill="var(--board-frame-border)" opacity="0.45" />
        <polygon points="210,60 364,122 210,184 56,122" fill="var(--board-sq-dark)" />
        <polygon points="210,68 348,122 210,176 72,122" fill="var(--board-sq-light)" />
        <polygon points="210,68 279,95 210,122 141,95" fill="var(--board-sq-dark)" opacity="0.86" />
        <polygon points="210,122 279,149 210,176 141,149" fill="var(--board-sq-dark)" opacity="0.86" />
      </svg>
    </div>
  );
}

/**
 * Reusable full-bleed scroll-driven 3D Staunton chessboard hero for Hearth, Frost,
 * and Verdant — matching Solstice's exact box-free spatial craftsmanship while
 * reusing the single lazy Three.js dependency.
 */
export function SpatialChessHero({
  themeId,
  reducedMotion,
  boardSectionId,
  stageBackdrop,
  stageOverlay,
}: SpatialChessHeroProps) {
  const preset = SPATIAL_THEME_PRESETS[themeId];
  const storyRef = useRef<HTMLElement | null>(null);
  const worldRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const exitRef = useRef(0);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef(0);
  const chapterRef = useRef<0 | 1 | 2>(0);
  const [chapter, setChapter] = useState<0 | 1 | 2>(0);
  const [fallback, setFallback] = useState(false);

  // Eased scroll position, shared by the backdrop, the exit and the camera (no React renders per frame)
  useEffect(() => {
    let shownStep = -1;
    return mountSmoothStory({
      instant: reducedMotion,
      read: () => {
        const storyEl = storyRef.current;
        if (!storyEl) return null;
        return storyScroll(-storyEl.getBoundingClientRect().top, storyEl.offsetHeight, window.innerHeight);
      },
      write: ({ progress, exit }) => {
        const worldEl = worldRef.current;
        const stageEl = stageRef.current;
        if (!worldEl || !stageEl) return;
        progressRef.current = progress;
        exitRef.current = exit;

        // The backdrop fills the screen, so repaint it only on a visible change: the
        // two ends are at most 13 shades apart, which 16 steps cover without a seam.
        const step = Math.round(progress * BACKDROP_STEPS);
        if (step !== shownStep) {
          shownStep = step;
          const [g0, g1, g2] = interpolatePresetBg(preset, step / BACKDROP_STEPS);
          worldEl.style.setProperty("--sp-bg0", g0);
          worldEl.style.setProperty("--sp-bg1", g1);
          worldEl.style.setProperty("--sp-bg2", g2);
        }
        const exitText = exit.toFixed(4);
        if (stageEl.style.getPropertyValue("--sp-exit") !== exitText) {
          worldEl.style.setProperty("--sp-exit", exitText);
          stageEl.style.setProperty("--sp-exit", exitText);
        }
        stageEl.dataset.exiting = exit > 0.16 ? "true" : "false";

        const nextChapter = chapterIndex(progress);
        if (nextChapter !== chapterRef.current) {
          chapterRef.current = nextChapter;
          setChapter(nextChapter);
        }
      },
    });
  }, [preset, reducedMotion]);

  // Lazy StrictMode-safe Three.js boot (requestIdleCallback, offscreen pause, full dispose)
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    let rafId: number | null = null;
    let idleHandle: number | null = null;
    let usedIdle = false;
    let ro: ResizeObserver | null = null;
    let io: IntersectionObserver | null = null;
    let renderer: import("three").WebGLRenderer | null = null;
    let sceneHandle: SpatialChessSceneHandle | null = null;
    let onPointerMove: ((e: PointerEvent) => void) | null = null;
    let onContextLost: ((e: Event) => void) | null = null;

    const cleanup = () => {
      cancelled = true;
      if (idleHandle !== null) {
        if (usedIdle && typeof window.cancelIdleCallback === "function") {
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
      ro?.disconnect();
      io?.disconnect();
      if (onPointerMove) window.removeEventListener("pointermove", onPointerMove);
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
          readBrowserPowerSignals({ reduceMotion: reducedMotion }),
        );
        if (power.useSvgFallback) {
          if (!cancelled) setFallback(true);
          return;
        }

        const [THREE, sceneMod] = await Promise.all([
          import("three"),
          import("@/lib/themes/spatial-chess-scene"),
        ]);
        if (cancelled || !hostRef.current) return;

        const r = new THREE.WebGLRenderer({ antialias: power.tier === "high", alpha: true });
        let ratio = Math.min(window.devicePixelRatio || 1, power.maxDpr);
        let frameNo = 0;
        let avgFrameMs = 16;
        r.setPixelRatio(ratio);
        r.outputColorSpace = THREE.SRGBColorSpace;
        r.toneMapping = THREE.ACESFilmicToneMapping;
        r.toneMappingExposure = preset.exposure;
        r.shadowMap.enabled = power.shadows;
        if (power.shadows) {
          r.shadowMap.type = THREE.PCFShadowMap;
        }
        renderer = r;

        onContextLost = (e: Event) => {
          e.preventDefault();
          if (!cancelled) setFallback(true);
        };
        r.domElement.addEventListener("webglcontextlost", onContextLost);
        hostRef.current.appendChild(r.domElement);

        const handle = sceneMod.createSpatialChessScene(THREE, preset);
        sceneHandle = handle;
        const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);

        let px = 0;
        let py = 0;
        let tx = 0;
        let ty = 0;
        let isVisible = true;
        let pullback = 1;
        let lastTime = performance.now();
        const startTime = lastTime;

        const drawFrame = (elapsedSec: number, dtSec: number) => {
          const follow = followShare(3, dtSec);
          px += (tx - px) * follow;
          py += (ty - py) * follow;
          handle.cam(camera, progressRef.current, pullback, exitRef.current);
          handle.update(elapsedSec, dtSec, px, py, progressRef.current, reducedMotion);
          r.render(handle.scene, camera);
        };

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
          drawFrame((performance.now() - startTime) / 1000, 0);
        };

        // Build every shader before the first frame, so none stalls a scroll later.
        handle.cam(camera, progressRef.current, pullback, exitRef.current);
        await r.compileAsync(handle.scene, camera);
        if (cancelled || !hostRef.current) return;

        ro = new ResizeObserver(fit);
        ro.observe(hostRef.current);
        fit();
        hostRef.current.dataset.ready = "true";

        if (!reducedMotion) {
          onPointerMove = (e: PointerEvent) => {
            tx = e.clientX / Math.max(1, window.innerWidth) - 0.5;
            ty = e.clientY / Math.max(1, window.innerHeight) - 0.5;
          };
          window.addEventListener("pointermove", onPointerMove, { passive: true });

          io = new IntersectionObserver((entries) => {
            isVisible = Boolean(entries[0]?.isIntersecting);
          });
          io.observe(hostRef.current);

          const gate = createFrameGate(r.getContext() as WebGL2RenderingContext);
          const loop = (now: number) => {
            if (cancelled) return;
            rafId = window.requestAnimationFrame(loop);
            // The board has fully dissolved into the playable one by an exit of 0.9.
            if (!isVisible || document.hidden || exitRef.current > 0.9) {
              lastTime = now;
              return;
            }
            if (!gate.ready()) return;
            const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
            lastTime = now;
            frameNo += 1;
            // Slow devices trade a little sharpness for a steady frame rate. Shadows
            // stay: dropping them would rebuild every shader in the middle of a scroll.
            avgFrameMs += (dt * 1000 - avgFrameMs) * 0.05;
            if (frameNo > 90 && avgFrameMs > POWER_TIER_THRESHOLDS.slowFrameMs && ratio > 0.75) {
              ratio = Math.max(0.75, ratio * 0.75);
              r.setPixelRatio(ratio);
              frameNo = 0;
              avgFrameMs = 16;
            }
            drawFrame((now - startTime) / 1000, dt);
            gate.sent();
          };
          rafId = window.requestAnimationFrame(loop);
        } else {
          let prevP = progressRef.current;
          const check = () => {
            if (cancelled) return;
            rafId = window.requestAnimationFrame(check);
            if (!document.hidden && Math.abs(progressRef.current - prevP) > 0.001) {
              prevP = progressRef.current;
              drawFrame(0, 0);
            }
          };
          rafId = window.requestAnimationFrame(check);
        }
      } catch {
        if (!cancelled) setFallback(true);
      }
    };

    if (typeof window.requestIdleCallback === "function") {
      usedIdle = true;
      idleHandle = window.requestIdleCallback(() => {
        void boot();
      });
    } else {
      usedIdle = false;
      idleHandle = window.setTimeout(() => {
        void boot();
      }, 60);
    }

    return cleanup;
  }, [preset, reducedMotion]);

  const jumpToChapter = useCallback(
    (index: 0 | 1 | 2) => {
      const storyEl = storyRef.current;
      if (!storyEl) return;
      const track = storyTrack(storyEl.offsetHeight, window.innerHeight);
      const targetTop = storyEl.offsetTop + ((index + 0.5) / 3) * track;
      window.scrollTo({
        top: targetTop,
        behavior: reducedMotion ? "auto" : "smooth",
      });
    },
    [reducedMotion],
  );

  const scrollToBoard = () => {
    const el = document.getElementById(boardSectionId);
    if (!el) return;
    el.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
  };

  return (
    <section
      ref={storyRef}
      className="spatial-story"
      aria-label={`${getThemeDefinition(themeId).name} 3D chess showcase`}
    >
      {/* One fixed world behind the hero and everything below it, so the page
          never changes room. Shared rain, snow and fog run just above it. */}
      <div
        ref={worldRef}
        aria-hidden="true"
        className="spatial-world"
        style={
          {
            "--sp-bg0": preset.bgStart[0],
            "--sp-bg1": preset.bgStart[1],
            "--sp-bg2": preset.bgStart[2],
          } as React.CSSProperties
        }
      >
        {stageBackdrop}
        <div className="spatial-world-scrim" />
      </div>

      <div className="spatial-pin">
        <div ref={stageRef} className="spatial-stage">
          <div className="spatial-canvas-layer">
            {fallback ? (
              <SpatialFallbackSvg />
            ) : (
              <div
                ref={hostRef}
                className="spatial-canvas-host"
                role="img"
                aria-label="A full-bleed 3D Staunton chessboard. Scrolling orbits the board and plays an opening sequence."
              />
            )}
          </div>

          <div className="spatial-overlay">
            <div className="spatial-overlay-top">
              {preset.chapters.map((item, idx) => {
                const isActive = chapter === idx;
                return (
                  <div
                    key={item.id}
                    className={`spatial-chapter${isActive ? " is-active" : ""}`}
                    aria-hidden={!isActive}
                  >
                    {idx === 0 ? (
                      <>
                        <h1 className="spatial-h1">
                          {item.headline}{" "}
                          {item.emphasis && <strong>{item.emphasis}</strong>}
                        </h1>
                        <p className="spatial-lead">{item.lead}</p>
                      </>
                    ) : (
                      <>
                        <h2 className="spatial-h2">{item.headline}</h2>
                        <p className="spatial-lead">{item.lead}</p>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="spatial-overlay-bottom">
              {preset.chapters.map((item, idx) => {
                const isActive = chapter === idx;
                return (
                  <div
                    key={`${item.id}-cta`}
                    className={`spatial-chapter-ctrl${isActive ? " is-active" : ""}`}
                    inert={!isActive || undefined}
                  >
                    <div className="spatial-cta-row">
                      {item.ctaHref && item.ctaLabel && (
                        <Link
                          href={item.ctaHref}
                          className="spatial-cta-primary"
                          tabIndex={isActive ? 0 : -1}
                        >
                          <span>{item.ctaLabel}</span>
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </Link>
                      )}
                      {idx === 0 && (
                        <button
                          type="button"
                          onClick={scrollToBoard}
                          className="spatial-cta-ghost"
                          tabIndex={isActive ? 0 : -1}
                        >
                          <span>Try board below</span>
                          <ArrowDown className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="spatial-dots" role="tablist" aria-label="Story chapters">
            {preset.chapters.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={chapter === idx}
                aria-label={item.label}
                className="spatial-dot-btn"
                onClick={() => jumpToChapter(idx as 0 | 1 | 2)}
              >
                <span className="spatial-dot-pill" aria-hidden="true" />
              </button>
            ))}
          </div>

          {stageOverlay}
        </div>
      </div>
    </section>
  );
}
