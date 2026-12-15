import { Compass, Cpu, Users } from "lucide-react";
import { HowItWorksCta } from "@/components/HowItWorksCta";

export function HowItWorks() {
  return (
    <section className="py-20 px-4 w-full">
      <div className="mx-auto max-w-5xl">
        <div className="mb-12 max-w-2xl">
          <span className="camp-badge camp-badge-yellow mb-3">
            How Next-Chess works
          </span>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-white mb-3 clay-fade-in motion-reduce:animate-none">
            Three ways onto the board
          </h2>
          <p className="text-slate-300 text-sm sm:text-base font-medium leading-relaxed">
            Jump straight into a casual board as a guest, practice against local Stockfish, or open a room code with a friend.
          </p>
        </div>

        {/* Asymmetric 12-column editorial layout (no identical 3-col boilerplate grid) */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          <article className="md:col-span-7 camp-card-canvas ice-showcase-card snow-cap snow-cap-panel frost-corners p-6 sm:p-7 flex flex-col justify-between clay-fade-in motion-reduce:animate-none">
            <div>
              <div className="flex items-center justify-between gap-3 mb-4">
                <span className="w-11 h-11 rounded-2xl bg-amber-300 text-amber-950 flex items-center justify-center shadow-sm">
                  <Compass className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className="camp-badge camp-badge-yellow text-[11px]">
                  Instant start
                </span>
              </div>
              <h3 className="text-xl sm:text-2xl font-black text-gray-950 mb-2">
                Play immediately, track games when ready
              </h3>
              <p className="text-sm text-gray-800 leading-relaxed font-medium">
                Every practice mode opens right away without forced sign-up. Sign in whenever you want to keep an Elo rating, review full move evaluations, or add friends.
              </p>
            </div>
            <div className="ice-step-footer mt-6 pt-3 border-t border-amber-900/20 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-gray-800">
              <span>Guest practice enabled</span>
              <span>PGN history saved for accounts</span>
            </div>
          </article>

          <article
            style={{ animationDelay: "70ms" }}
            className="md:col-span-5 camp-card-canvas ice-showcase-card snow-cap snow-cap-panel frost-corners p-6 sm:p-7 flex flex-col justify-between clay-fade-in motion-reduce:animate-none"
          >
            <div>
              <div className="flex items-center justify-between gap-3 mb-4">
                <span className="w-11 h-11 rounded-2xl bg-emerald-300 text-emerald-950 flex items-center justify-center shadow-sm">
                  <Cpu className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className="camp-badge camp-badge-teal text-[11px]">
                  Browser WASM
                </span>
              </div>
              <h3 className="text-xl font-black text-gray-950 mb-2">
                Calibrated Stockfish bots
              </h3>
              <p className="text-sm text-gray-800 leading-relaxed font-medium">
                Pick from five ratings between Beginner and Expert (~2350 Elo), choose optional hint and undo limits, and play with zero server lag.
              </p>
            </div>
            <div className="ice-step-footer mt-6 pt-3 border-t border-amber-900/20 text-xs font-bold text-gray-800">
              <span>Runs offline inside a Web Worker</span>
            </div>
          </article>

          <article
            style={{ animationDelay: "140ms" }}
            className="md:col-span-12 camp-card-canvas ice-showcase-card snow-cap snow-cap-panel frost-corners p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-6 clay-fade-in motion-reduce:animate-none"
          >
            <div className="max-w-2xl">
              <div className="flex items-center gap-3 mb-3">
                <span className="w-10 h-10 rounded-2xl bg-[var(--accent-teal)] text-[var(--surface-canvas-top)] flex items-center justify-center shadow-sm shrink-0">
                  <Users className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className="camp-badge camp-badge-teal text-[11px]">
                  Local & Online
                </span>
              </div>
              <h3 className="text-xl font-black text-gray-950 mb-1.5">
                Pass-and-play or private 6-character room codes
              </h3>
              <p className="text-sm text-gray-800 leading-relaxed font-medium">
                Share one screen for across-the-table games with optional flipped headers, or open an online room with timed clocks, rematch offers, and real-time sync.
              </p>
            </div>
            <div className="ice-step-footer shrink-0 pt-3 md:pt-0 md:pl-6 md:border-l border-amber-900/20 text-xs font-bold text-gray-800 space-y-1">
              <div>Standard clocks or custom minutes</div>
              <div>Fair-play rated rules supported</div>
            </div>
          </article>
        </div>

        {/* Tactile CTA button */}
        <HowItWorksCta />
      </div>
    </section>
  );
}
