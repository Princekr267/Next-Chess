# Audio System Architecture (`next-chess`)

All sound effects and theme music are synthesized at runtime in the browser — zero audio files, zero samples.

- **SFX:** Raw Web Audio API (`src/lib/audio/sfx/`), zero external dependencies, loaded lazily on first sound interaction.
- **Music:** Generative engine powered by pinned `tone@15.1.22` (`src/lib/audio/music/`), dynamically imported via named exports **only** when music is enabled.

## Signal Graph

```
SFX voices (raw Web Audio, max 12 voices, +/-3% pitch/gain jitter)
  --> sfxBus (GainNode) ------+
                              +--> masterGain --> limiter (DynamicsCompressor, -3 dBFS) --> destination
Tone.js piece rigs            |
  --> outputGain (crossfade) -+
  --> musicBus (GainNode) ----+
```

- `src/lib/audio/engine.ts` owns the **single** native `AudioContext` (`latencyHint: "interactive"`).
- `src/lib/audio/music/tone-bridge.ts` calls `setContext(nativeCtx, false)` strictly once before creating any Tone node or calling `getTransport()`.
- `engine.ts` listens with `ctx.addEventListener("statechange", ...)` because Tone's `setContext` overwrites `ctx.onstatechange`.
- Game-end jingles briefly duck `musicBus` by ~-8 dB and restore to the target music volume.

## File Map

| Path | Responsibility |
|---|---|
| `src/lib/audio/engine.ts` | Lazy singleton `AudioContext`, master bus graph, limiter, ducking, idle suspend |
| `src/lib/audio/prefs.ts` | `zod`-validated `localStorage` prefs (`next_chess_audio_prefs_v1`) |
| `src/lib/audio/events.ts` | `SoundEvent` union + `soundForMove()` / `soundForMoveMeta()` classifier |
| `src/lib/audio/online-dedupe.ts` | `MoveVersionDedupe` keyed by authoritative room `version` |
| `src/lib/audio/sfx/voices.ts` | Per-theme SFX timbre definitions (`classic`, `frost`, `summer`, `monsoon`) |
| `src/lib/audio/sfx/index.ts` | Voice manager, shared noise buffer, `onended` disconnect, voice stealing |
| `src/lib/audio/music/tone-bridge.ts` | Sole module importing `tone` (dynamic named imports, `TONE_SILENCE_LOGGING = true`) |
| `src/lib/audio/music/rng.ts` | Seeded `mulberry32` PRNG + title generator |
| `src/lib/audio/music/theory.ts` | Scales/modes, chord voicings, weighted stepwise melody & phrase generator |
| `src/lib/audio/music/voices.ts` | Tone synth layers, shared delay/reverb (reverb skipped in lite mode), ambience |
| `src/lib/audio/music/manager.ts` | Playback, 2 s equal-power crossfade, last-5 seed history, visibility handling, Media Session |
| `src/lib/audio/music/recipes/*.ts` | Theme recipes (`classic`, `frost`, `summer`, `monsoon`) + dynamic loader `index.ts` |
| `src/components/audio/AudioProvider.tsx` | Client provider + `useSound()` hook |
| `src/components/audio/AudioControl.tsx` | Nav button & popover (desktop + mobile) |
| `src/app/dev/audio/page.tsx` | Dev-only audition bench (`notFound()` in production) |

## Hidden-Tab & Lite-Mode Behavior

- `muteWhenHidden = true` (default): pauses Tone `Transport` and suspends `AudioContext` on `visibilitychange`.
- `muteWhenHidden = false`: raises Tone `getContext().lookAhead` to `1.8 s` while hidden and restores `0.1 s` when visible.
- When `reduceEffects` or `prefers-reduced-motion` is enabled (**lite mode**), `Reverb` and `skipInLite` layers are omitted to save CPU/memory.

## Add a New Theme Sound Pack (< 5 Minutes)

1. Add a timbre entry to `SFX_TIMBRES` in `src/lib/audio/sfx/voices.ts`.
2. Create `src/lib/audio/music/recipes/<packId>.ts` with tuning constants at the top.
3. Add an explicit literal dynamic import entry in `RECIPE_LOADERS` inside `src/lib/audio/music/recipes/index.ts`.
4. Add `audio: { packId: "<packId>", label: "..." }` (matching `soundPack`) in `src/lib/themes/registry.ts`.
5. Run `npm run check` (`registry.test.ts` verifies `soundPack === audio.packId`).

## Tuning a Recipe

Every recipe puts its knobs at the top of `src/lib/audio/music/recipes/<packId>.ts`:
- `BPM`, `ROOT_PC`, `ALT_ROOTS`
- `REVERB_DECAY_SEC`, `REVERB_WET`, `DELAY_WET`, `BRIGHTNESS_HZ`
- `MAX_POLYPHONY`, `BARS_PER_CHORD`
- Per-layer `gain`, `octave`, `density`, `filterHz`, `skipInLite`

Open `/dev/audio` in development (`npm run dev`) to audition every SFX and crossfade recipes with live node/voice counts.
