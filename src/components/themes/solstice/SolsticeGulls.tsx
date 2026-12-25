"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  createFlightScheduler,
  planFlight,
  type FlightPlan,
  type FlightScheduler,
} from "@/lib/themes/sky/gull-flight";

const vars = (values: Record<string, string | number>) => values as CSSProperties;

/** Side view, facing right. Each wing is its own layer, hinged at the shoulder. */
function Gull({ flight, index }: { flight: FlightPlan; index: number }) {
  const g = flight.gulls[index];
  return (
    <div
      className="solstice-gull"
      style={vars({
        "--gull-x": `${g.dx * g.scale}px`,
        "--gull-y": `${g.dy * g.scale}px`,
        "--gull-scale": g.scale,
        "--gull-flap": `${g.flapSec}s`,
        "--gull-phase": `${-g.phase}s`,
      })}
    >
      <div className="solstice-gull-bob">
        <svg className="solstice-gull-wing solstice-gull-wing-far" viewBox="0 0 48 44">
          <path d="M33 44C32 33 29 25 21 17C15 11 8 6 1 2C10 3 21 7 29 14C37 21 42 32 43 44Z" />
        </svg>
        <svg className="solstice-gull-body" viewBox="0 0 72 22">
          <path d="M1 9C8 8 15 8 21 8C29 5 39 3 48 4C52 1.6 58 1.4 61.4 4C65 4.6 68.4 6 71 8C67.6 8.6 64 9 61.4 9.4C57 14 48 17 38 16.6C28 16.2 20 13.6 13 12C9 12 4 11.4 1 9Z" />
        </svg>
        <svg className="solstice-gull-wing" viewBox="0 0 48 44">
          <path d="M31 44C30 33 27 25 19 17C13 11 7 5 0 0C10 2 21 6 30 13C39 20 45 32 46 44Z" />
        </svg>
      </div>
    </div>
  );
}

/** A rare crossing of one to three gulls. Renders nothing between flights. */
export function SolsticeGulls() {
  const [flight, setFlight] = useState<FlightPlan | null>(null);
  const [hidden, setHidden] = useState(false);
  const schedulerRef = useRef<FlightScheduler | null>(null);

  useEffect(() => {
    const scheduler = createFlightScheduler({
      rand: Math.random,
      visible: !document.hidden,
      onFlight: () => setFlight(planFlight(Math.random, window.innerWidth)),
    });
    schedulerRef.current = scheduler;
    const onVisibility = () => {
      setHidden(document.hidden);
      scheduler.setVisible(!document.hidden);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      scheduler.dispose();
      schedulerRef.current = null;
    };
  }, []);

  if (!flight) return null;
  return (
    <div
      data-testid="solstice-flight"
      data-direction={flight.direction}
      data-paused={hidden ? "true" : "false"}
      className="solstice-flight"
      style={vars({
        "--flight-top": `${flight.altitude}%`,
        "--flight-sec": `${flight.durationSec}s`,
        "--flight-rise": `${flight.rise}px`,
        "--flight-bow": `${flight.bow}px`,
        "--flight-haze": `${Math.round((1 - flight.nearness) * 45)}%`,
      })}
    >
      <div
        className="solstice-flight-across"
        onAnimationEnd={(e) => {
          if (e.target !== e.currentTarget) return;
          setFlight(null);
          schedulerRef.current?.landed();
        }}
      >
        <div className="solstice-flight-curve">
          {flight.gulls.map((_, i) => (
            <Gull key={i} flight={flight} index={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
