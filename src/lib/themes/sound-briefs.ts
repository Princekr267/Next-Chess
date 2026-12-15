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
  summer: {
    move: "Cool glazed ceramic piece tap on stone (~55 ms).",
    capture: "Crisp stoneware click with short bright slap.",
    check: "Clear pool-tile ceramic harmonic ping.",
    start: "Light dry stone placement click.",
    win: "Bright sunlit acoustic marimba triad.",
    lose: "Dry stone settle thud.",
  },
  monsoon: {
    move: "Heavy resin piece set against wet slate (~75 ms).",
    capture: "Sharp water-damped slate click.",
    check: "Distant low thunder-plate resonant swell (~300 ms).",
    start: "Soft rain-pane tap.",
    win: "Warm low cello pizzicato fifth.",
    lose: "Soft single raindrop splash.",
  },
  autumn: {
    move: "Warm dry hardwood knock on maple (~85 ms).",
    capture: "Crisper walnut strike with dry leaf rustle.",
    check: "Short muted copper tuning-fork ping.",
    start: "Light parchment ledger turn.",
    win: "Ascending acoustic folk-guitar fifth.",
    lose: "Low damped wood knock.",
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
