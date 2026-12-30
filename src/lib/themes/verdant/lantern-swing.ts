/**
 * The Verdant lantern as a pendulum. A passing cursor drags it along, a click
 * or tap gives it a push and stirs the flame. Nothing runs while it hangs still.
 */

export interface LanternState {
  /** Degrees. Positive swings the lantern to the left of the screen. */
  angle: number;
  speed: number;
  tassel: number;
  tasselSpeed: number;
  /** Extra light from a stirred flame, 0 to 1. */
  flare: number;
}

export const MAX_SWING_DEG = 20;
const STIFFNESS = 8.6; // One swing takes about two seconds.
const DAMPING = 0.95;
const TASSEL_STIFFNESS = 46;
const TASSEL_DAMPING = 3.2;
const FLARE_FADE = 1.7;
const STEP_SEC = 1 / 120;

export function createLanternState(): LanternState {
  return { angle: 0, speed: 0, tassel: 0, tasselSpeed: 0, flare: 0 };
}

/** Moves the lantern on by `seconds`. Returns false once it hangs still. */
export function stepLantern(s: LanternState, seconds: number): boolean {
  for (let left = Math.min(seconds, 0.1); left > 0; left -= STEP_SEC) {
    const dt = Math.min(left, STEP_SEC);
    s.speed += (-STIFFNESS * s.angle - DAMPING * s.speed) * dt;
    s.angle += s.speed * dt;
    if (Math.abs(s.angle) > MAX_SWING_DEG) {
      s.angle = Math.sign(s.angle) * MAX_SWING_DEG;
      s.speed *= 0.5;
    }
    // The tassel trails behind the paper.
    s.tasselSpeed += (-TASSEL_STIFFNESS * s.tassel - TASSEL_DAMPING * s.tasselSpeed - s.speed * 6) * dt;
    s.tassel += s.tasselSpeed * dt;
    s.flare -= s.flare * FLARE_FADE * dt;
  }
  const moving =
    Math.abs(s.angle) > 0.03 || Math.abs(s.speed) > 0.05 || Math.abs(s.tassel) > 0.05 || s.flare > 0.01;
  if (!moving) Object.assign(s, createLanternState());
  return moving;
}

/** The cursor went past: `speedX` in px per ms, `nearness` from 0 (far) to 1 (on the paper). */
export function brushLantern(s: LanternState, speedX: number, nearness: number): void {
  const push = Math.max(-3, Math.min(3, speedX)) * nearness * nearness * 7;
  // Rotating clockwise about the hook moves the lantern left, so the sign flips.
  s.speed = Math.max(-60, Math.min(60, s.speed - push));
}

/** A click: `side` runs from -1 (left edge) to 1 (right edge), and it swings away from it. */
export function tapLantern(s: LanternState, side: number): void {
  const direction = side > 0 ? 1 : -1;
  s.speed = Math.max(-60, Math.min(60, s.speed + direction * (24 + 16 * Math.min(1, Math.abs(side)))));
  s.flare = 1;
}

const CONTROLS = "a, button, input, select, textarea, label, summary, [role='button'], [role='slider'], dialog";

/** Connects a lantern element to the pointer. Returns a function that disconnects it. */
export function attachLanternSwing(lantern: HTMLElement): () => void {
  const state = createLanternState();
  let frame = 0;
  let last = 0;
  let pointer: { x: number; at: number } | null = null;
  let home: DOMRect | null = null;

  const paint = () => {
    lantern.style.setProperty("--swing", `${state.angle.toFixed(3)}deg`);
    lantern.style.setProperty("--tassel-swing", `${state.tassel.toFixed(3)}deg`);
    lantern.style.setProperty("--flare", state.flare.toFixed(3));
  };
  const tick = (now: number) => {
    const moving = stepLantern(state, (now - last) / 1000);
    last = now;
    paint();
    if (moving) {
      frame = requestAnimationFrame(tick);
      return;
    }
    frame = 0;
    home = null;
    delete lantern.dataset.swinging;
  };
  const wake = () => {
    if (frame) return;
    lantern.dataset.swinging = "true";
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  // Measured only when needed, never while it swings: a turned box reads wider.
  const measure = () => (home ??= lantern.getBoundingClientRect());
  const forget = () => {
    if (!frame) home = null;
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    const before = pointer;
    pointer = { x: e.clientX, at: e.timeStamp };
    const ms = before ? e.timeStamp - before.at : 0;
    if (!before || ms <= 0 || ms > 120) return;
    const box = measure();
    const reachX = box.width * 1.1;
    const reachY = box.height * 0.75;
    const away = Math.hypot(
      (e.clientX - (box.left + box.width / 2)) / reachX,
      (e.clientY - (box.top + box.height / 2)) / reachY,
    );
    if (away >= 1) return;
    brushLantern(state, (e.clientX - before.x) / ms, 1 - away);
    wake();
  };
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 || (e.target instanceof Element && e.target.closest(CONTROLS))) return;
    const box = lantern.getBoundingClientRect();
    const pad = Math.max(0, (44 - box.width) / 2) + 6;
    if (
      e.clientX < box.left - pad ||
      e.clientX > box.right + pad ||
      e.clientY < box.top - pad ||
      e.clientY > box.bottom + pad
    ) {
      return;
    }
    tapLantern(state, (e.clientX - (box.left + box.width / 2)) / (box.width / 2));
    wake();
  };

  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerdown", onDown, { passive: true });
  window.addEventListener("scroll", forget, { passive: true });
  window.addEventListener("resize", forget, { passive: true });
  return () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerdown", onDown);
    window.removeEventListener("scroll", forget);
    window.removeEventListener("resize", forget);
    cancelAnimationFrame(frame);
    Object.assign(state, createLanternState());
    paint();
    delete lantern.dataset.swinging;
  };
}
