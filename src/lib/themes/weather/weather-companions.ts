/**
 * Things that move with the weather but are not drawn by it. The weather
 * engine steps them inside its own frame loop, so they rest automatically
 * whenever weather is off.
 */
import type { ForceField, WeatherEnv } from "./weather-core";

export interface WeatherCompanion {
  /**
   * Re-read layout. `covered`: the page behind the hero or Focus mode is hidden.
   * `clear`: the board column to stay out of.
   */
  measure: (covered: boolean, clear?: Pick<WeatherEnv, "clearX0" | "clearX1">) => void;
  step: (dtSec: number, field: ForceField | null, wind: number) => void;
  /** True when a falling drop landed on this companion. */
  hit: (x: number, prevY: number, y: number, depth: number) => boolean;
  reset: () => void;
}

const companions = new Set<WeatherCompanion>();

export function registerWeatherCompanion(companion: WeatherCompanion): () => void {
  companions.add(companion);
  return () => {
    companions.delete(companion);
    companion.reset();
  };
}

export function getWeatherCompanions(): ReadonlySet<WeatherCompanion> {
  return companions;
}
