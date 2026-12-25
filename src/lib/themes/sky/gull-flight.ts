/** Pure planning for Solstice's gulls: when they come, and how they cross. */

export const FLIGHT_GAP_MS = [20_000, 45_000] as const;
export const MAX_GULLS = 3;

export interface GullPlan {
  /** Offset from the leader, in px at full size. */
  dx: number;
  dy: number;
  scale: number;
  /** Seconds into its own flap-and-glide cycle. */
  phase: number;
  flapSec: number;
}

export interface FlightPlan {
  direction: "right" | "left";
  /** Height of the path from the top of the sky, in percent. */
  altitude: number;
  /** 0 far away, 1 close. */
  nearness: number;
  /** Total climb or dip along the way, in px (up is negative). */
  rise: number;
  /** Depth of the gentle curve, in px. */
  bow: number;
  speed: number;
  durationSec: number;
  gulls: GullPlan[];
}

const between = (rand: () => number, low: number, high: number) => low + rand() * (high - low);

export function nextFlightGap(rand: () => number): number {
  return between(rand, FLIGHT_GAP_MS[0], FLIGHT_GAP_MS[1]);
}

export function planFlight(rand: () => number, viewportWidth: number): FlightPlan {
  const direction = rand() < 0.5 ? "right" : "left";
  const nearness = rand();
  const scale = 0.42 + nearness * 0.58;
  // Farther birds are smaller, higher and slower across the view.
  const speed = 42 + nearness * 50 + rand() * 8;
  const count = 1 + Math.floor(rand() * MAX_GULLS * 0.999);
  const gulls: GullPlan[] = [];
  for (let i = 0; i < count; i += 1) {
    gulls.push({
      dx: -i * between(rand, 62, 96),
      dy: i === 0 ? 0 : (i % 2 ? 1 : -1) * between(rand, 16, 34),
      scale: scale * (i === 0 ? 1 : between(rand, 0.86, 0.98)),
      phase: rand() * 5,
      flapSec: between(rand, 4.6, 6),
    });
  }
  return {
    direction,
    altitude: between(rand, 9, 20) + nearness * 10,
    nearness,
    rise: between(rand, -34, 34),
    bow: between(rand, 10, 26) * (rand() < 0.5 ? -1 : 1),
    speed,
    durationSec: (viewportWidth + 480) / speed,
    gulls,
  };
}

export interface FlightScheduler {
  /** Call when a crossing ends; the next gap starts then. */
  landed: () => void;
  setVisible: (visible: boolean) => void;
  dispose: () => void;
}

/**
 * One flight at a time: a random gap, a crossing, then a new gap. Hiding the
 * tab drops the waiting gap, and showing it again starts a fresh one.
 */
export function createFlightScheduler(options: {
  rand: () => number;
  visible: boolean;
  onFlight: () => void;
}): FlightScheduler {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let flying = false;
  let visible = options.visible;
  let disposed = false;

  const stop = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const wait = () => {
    stop();
    if (disposed || flying || !visible) return;
    timer = setTimeout(() => {
      timer = null;
      flying = true;
      options.onFlight();
    }, nextFlightGap(options.rand));
  };
  wait();

  return {
    landed: () => {
      flying = false;
      wait();
    },
    setVisible: (next) => {
      visible = next;
      if (visible) wait();
      else stop();
    },
    dispose: () => {
      disposed = true;
      stop();
    },
  };
}
