import { createIcicleFringe } from "@/lib/themes/frost/icicles";
import { frond } from "@/lib/themes/frond";
import type { ThemeId } from "@/lib/themes/types";
import type { SprayLeaf } from "@/lib/themes/verdant/leaf-spray";
import { IcicleFringeArt } from "../frost/IcicleFringeArt";
import { LeafSpray } from "../verdant/LeafSpray";

export type CardDecorSize = "card" | "console";
interface DecorProps {
  size: CardDecorSize;
  idPrefix: string;
}

/* ── Frost: a snow-laden eave with icicles, and drifts at the foot ───────── */
const FROST_FRINGES = {
  card: { width: 470, height: 90, fringe: createIcicleFringe({ width: 470, seed: 31, ledge: 14, maxLength: 74, crown: 15, calm: [235, 104] }) },
  console: { width: 740, height: 90, fringe: createIcicleFringe({ width: 740, seed: 12, ledge: 11, maxLength: 22, crown: 14 }) },
} as const;

function FrostDecor({ size, idPrefix }: DecorProps) {
  const { width, height, fringe } = FROST_FRINGES[size];
  return (
    <>
      <div className="deco-eave">
        <IcicleFringeArt fringe={fringe} width={width} height={height} idPrefix={`${idPrefix}-eave`} stretch />
      </div>
      <svg viewBox="0 0 470 40" preserveAspectRatio="none" className="deco-drift">
        <path d="M-6 40C-4 20 22 6 62 13C108 21 126 33 176 35C250 41 290 41 338 32C380 27 402 8 436 8C462 8 474 24 476 40Z" fill="var(--deco-snow-shade)" />
        <path d="M-8 40C-6 27 20 15 54 20C96 27 116 36 170 38C258 40 300 40 352 36C392 32 410 17 440 17C462 17 476 28 478 40Z" fill="var(--deco-snow)" />
      </svg>
    </>
  );
}

/* ── Verdant: wet leaves over the corners, one of them dripping ──────────── */
const SPRAY_TOP: readonly SprayLeaf[] = [
  { kind: "fern", x: 30, y: 30, length: 88, width: 40, rotation: -78, arc: 26 },
  { kind: "fern", x: 26, y: 34, length: 80, width: 36, rotation: 8, arc: -22 },
  { kind: "taro", x: 30, y: 34, length: 58, width: 44, rotation: -36, arc: -16 },
];
const SPRAY_FOOT: readonly SprayLeaf[] = [
  { kind: "fern", x: 100, y: 74, length: 80, width: 36, rotation: 104, arc: -22 },
  { kind: "taro", x: 98, y: 76, length: 48, width: 36, rotation: 142, arc: 14 },
];

function VerdantDecor() {
  return (
    <>
      <LeafSpray leaves={SPRAY_TOP} className="deco-leaves deco-leaves--top" />
      <LeafSpray leaves={SPRAY_FOOT} className="deco-leaves deco-leaves--foot" />
      <span className="deco-drip" />
    </>
  );
}

/* ── Solstice: palm fronds behind the corner, surf and a shell at the foot ─ */
const FROND_LONG = frond("card-frond-long", { leaflets: 11, length: 170, droop: 62, width: 1.1 });
const FROND_SHORT = frond("card-frond-short", { leaflets: 9, length: 128, droop: 40, width: 1 });

function SolsticeBackDecor() {
  return (
    <svg viewBox="-20 -76 250 220" className="deco-fronds">
      <path d={FROND_SHORT} transform="rotate(-34)" fill="var(--deco-frond-far)" />
      <path d={FROND_LONG} fill="var(--deco-frond)" />
      <path d={FROND_SHORT} transform="rotate(40)" fill="var(--deco-frond-lit)" />
    </svg>
  );
}

function SolsticeDecor() {
  return (
    <>
      <svg viewBox="0 0 470 60" preserveAspectRatio="none" className="deco-surf">
        <path d="M0 26C52 8 92 38 150 24S250 6 306 24S402 36 470 16V60H0Z" fill="var(--deco-sea-far)" />
        <path d="M0 38C60 22 104 50 168 38S272 22 330 38S424 48 470 32V60H0Z" fill="var(--deco-sea)" />
        <path d="M0 38C60 22 104 50 168 38S272 22 330 38S424 48 470 32" fill="none" stroke="var(--deco-foam)" strokeWidth="3" />
      </svg>
      <svg viewBox="0 0 48 44" className="deco-shell">
        <path d="M24 41L17 37C6 33 1 23 5 14C8 6 16 2 24 2S40 6 43 14C47 23 42 33 31 37Z" fill="var(--deco-shell)" />
        <path d="M24 38V4M20 37L12 7M28 37L36 7M17 35L5 15M31 35L43 15" stroke="var(--deco-shell-rib)" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        <path d="M17 37Q24 33 31 37L28 42H20Z" fill="var(--deco-shell-rib)" />
      </svg>
    </>
  );
}

/* ── Hearth: a brass picture lamp and engraved corner plates ─────────────── */
const PLATES = ["tl", "tr", "bl", "br"] as const;

function HearthDecor({ idPrefix }: DecorProps) {
  const brass = `${idPrefix}-brass`;
  const tube = `${idPrefix}-tube`;
  return (
    <>
      <svg viewBox="0 0 180 40" className="deco-lamp">
        <defs>
          <linearGradient id={tube} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--deco-brass-dark)" />
            <stop offset="0.28" stopColor="var(--deco-brass-lit)" />
            <stop offset="0.6" stopColor="var(--deco-brass)" />
            <stop offset="1" stopColor="var(--deco-brass-dark)" />
          </linearGradient>
        </defs>
        <path d="M84 40V25Q84 19 78 19M96 40V25Q96 19 102 19" stroke="var(--deco-brass-dark)" strokeWidth="4" fill="none" />
        <rect x="76" y="34" width="28" height="6" rx="2" fill={`url(#${tube})`} />
        <rect x="14" y="4" width="152" height="17" rx="8.5" fill={`url(#${tube})`} />
        <rect x="8" y="6" width="9" height="13" rx="3" fill="var(--deco-brass)" />
        <rect x="163" y="6" width="9" height="13" rx="3" fill="var(--deco-brass)" />
        <rect x="26" y="19" width="128" height="3" rx="1.5" fill="var(--deco-bulb)" />
      </svg>
      {PLATES.map((corner) => (
        <svg key={corner} viewBox="0 0 52 52" className={`deco-plate deco-plate--${corner}`}>
          <defs>
            <linearGradient id={`${brass}-${corner}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="var(--deco-brass-lit)" />
              <stop offset="0.5" stopColor="var(--deco-brass)" />
              <stop offset="1" stopColor="var(--deco-brass-dark)" />
            </linearGradient>
          </defs>
          <path d="M0 10Q0 0 10 0H50C46 6 40 6 36 9C31 13 34 19 28 22C24 24 24 24 22 28C19 34 13 31 9 36C6 40 6 46 0 50Z" fill={`url(#${brass}-${corner})`} />
          <path d="M5 40V12Q5 5 12 5H40" stroke="var(--deco-brass-dark)" strokeWidth="1" fill="none" opacity="0.7" />
          <path d="M14 26C14 18 18 14 26 14M12 20C14 16 16 14 20 12" stroke="var(--deco-brass-dark)" strokeWidth="1.1" fill="none" opacity="0.6" />
          <circle cx="11" cy="11" r="2.6" fill="var(--deco-brass-lit)" stroke="var(--deco-brass-dark)" strokeWidth="0.8" />
        </svg>
      ))}
    </>
  );
}

/** Scenery that sits behind the card surface. */
export function CardBackDecor({ themeId }: { themeId: ThemeId }) {
  return themeId === "summer" ? <SolsticeBackDecor /> : null;
}

/** Scenery on the card's edges. */
export function CardFrontDecor({ themeId, ...props }: DecorProps & { themeId: ThemeId }) {
  if (themeId === "frost") return <FrostDecor {...props} />;
  if (themeId === "monsoon") return <VerdantDecor />;
  if (themeId === "summer") return <SolsticeDecor />;
  return <HearthDecor {...props} />;
}
