# Sound

All sounds are synthesized at runtime with the Web Audio API. There are no audio files, no audio library and no background music.

```
voices (max 24) --> sfxBus --> masterGain --> limiter --> speakers
melodic notes ----> echo ------^
```

| Path | Responsibility |
|---|---|
| `src/lib/audio/engine.ts` | The single lazy `AudioContext`, volume, limiter, idle suspend |
| `src/lib/audio/prefs.ts` | Saved settings (`next_chess_audio_prefs_v1`); old music settings are ignored |
| `src/lib/audio/events.ts` | `SoundEvent` names and the move-to-sound rules |
| `src/lib/audio/sfx/voices.ts` | Per theme: piece timbre, scale, scroll melody, note instrument |
| `src/lib/audio/sfx/index.ts` | Plays events, scroll notes and thunder; frees every node |
| `src/lib/audio/scroll-melody.ts` | Turns the hero's scroll position into notes |
| `src/lib/audio/ui-sounds.ts` | Picks the sound for a clicked control |
| `src/lib/audio/online-dedupe.ts` | Stops an online move from sounding twice |
| `src/components/audio/AudioProvider.tsx` | `useSound()`, and the shared click, slider and thunder listeners |
| `src/components/audio/useHeroScrollSound.ts` | Connects a hero story to the melody |
| `src/components/audio/AudioControl.tsx` | Nav button and settings popover |
| `src/app/dev/audio/page.tsx` | Development page to hear every sound |

## Rules

- Do not call `playSound` for ordinary buttons. One listener already covers buttons, tabs, switches, range inputs and links. Put `data-sound="off"` on a control that makes its own sound.
- Scrolling plays at most one note every 95 ms, and jumps are silent.
- Thunder is cancelled by a check or a result, and is off when effects or motion are reduced.
- A hidden tab is silent.
- Browsers allow sound only after the first click, tap or key press.

## Add a theme's sounds

Add an entry to `SFX_TIMBRES` in `sfx/voices.ts`. Pick a pentatonic `scale` so any two notes fit together, and a `melody` of 32 indexes into it. `scroll-melody.test.ts` checks both. Then set `audio.packId` in `src/lib/themes/registry.ts` and listen at `/dev/audio`.
