import type { ThemeId, ThemeSoundBrief } from "./types";

/**
 * Sound direction contract ONLY (audio playback ships in the dedicated SOUND phase).
 * Each live/planned theme carries a 6-event timbre brief so CC0 assets can be sourced later.
 */
export const THEME_SOUND_BRIEFS: Record<ThemeId, ThemeSoundBrief> = {
  classic: {
    move: "Dry maple wooden tap, short body resonance (~80 ms).",
    capture: "Crisper hardwood clack with gentle double transient.",
    check: "Muted warm brass chime, single short decay.",
    start: "Soft cloth-and-wood board settle.",
    win: "Two-note ascending wooden marimba interval.",
    lose: "Single low muted felt thud.",
  },
  frost: {
    move: "Clean frosted-glass click over dense ice surface (~65 ms).",
    capture: "Crisp crystalline shard snap, bright high-mid transient, zero harshness.",
    check: "Thin etched glass hairline crack followed by cold harmonic ring.",
    start: "Quiet frost-rim brush, brief cold air intake (~180 ms).",
    win: "Clear two-tone winter glassbell fifth, brisk decay.",
    lose: "Low damped ice-pack settle, short muted resonance.",
  },
  midnight: {
    move: "Precision mechanical escapement tick.",
    capture: "Heavy brass chess-piece set on slate.",
    check: "Taut coiled spring ping.",
    start: "Mechanical clock wind click.",
    win: "Single resonant midnight bell strike.",
    lose: "Clock flag drop click.",
  },
  hearth: {
    move: "Soft padded leather-on-walnut thump.",
    capture: "Rich hollow walnut knock.",
    check: "Faint fireplace ember pop + warm wooden chime.",
    start: "Leather mat unroll brush.",
    win: "Warm low guitar harmonic.",
    lose: "Soft ash settle.",
  },
  evergreen: {
    move: "Turned boxwood piece muffled on wool felt.",
    capture: "Crisp wood-on-wood graze damped by felt.",
    check: "Small counter brass bell tap.",
    start: "Soft card-table baize brush.",
    win: "Clear brass counter bell chord.",
    lose: "Low muted felt knock.",
  },
};
