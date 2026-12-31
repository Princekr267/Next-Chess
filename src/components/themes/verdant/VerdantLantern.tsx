"use client";

import { useEffect, useRef } from "react";
import { attachLanternSwing } from "@/lib/themes/verdant/lantern-swing";
import { generateLantern, LANTERN, lanternHalfWidth } from "@/lib/themes/verdant-foliage";

const PAPER = generateLantern("verdant-lantern", 11, 5);
const CUT = LANTERN.cut;
const RIM = lanternHalfWidth(CUT);

const STRANDS = Array.from({ length: 13 }, (_, i) => {
  const x = -9 + i * 1.5;
  return `M${x * 0.4} 0Q${x * 1.05} 22 ${x} ${60 + ((i * 5) % 6)}`;
}).join("");

/** Two lacquer eaves with upturned tips, wide then narrow. */
const EAVE = `M${-RIM - 15} ${-CUT - 7}Q${-RIM - 4} ${-CUT - 4} ${-RIM + 1} ${-CUT}H${RIM - 1}Q${RIM + 4} ${-CUT - 4} ${RIM + 15} ${-CUT - 7}Q${RIM - 2} ${-CUT - 11} 14 ${-CUT - 20}H-14Q${-RIM + 2} ${-CUT - 11} ${-RIM - 15} ${-CUT - 7}Z`;
const CROWN = `M-23 ${-CUT - 24}Q-14 ${-CUT - 22} -11 ${-CUT - 19}H11Q14 ${-CUT - 22} 23 ${-CUT - 24}Q9 ${-CUT - 27} 5 ${-CUT - 34}H-5Q-9 ${-CUT - 27} -23 ${-CUT - 24}Z`;

/**
 * Hanging paper lantern: pleated paper painted with a leaf sprig, a lacquer
 * cap, a jade bead and a silk tassel. Its glow is a stack of pre-baked radial
 * gradients, so flicker (<= 8%) and sway are the only things that animate on
 * their own. When `interactive`, the cursor and clicks swing it.
 */
export function VerdantLantern({ idPrefix, interactive = false }: { idPrefix: string; interactive?: boolean }) {
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (interactive && rootRef.current) return attachLanternSwing(rootRef.current);
  }, [interactive]);
  const id = (name: string) => `${idPrefix}-${name}`;
  const url = (name: string) => `url(#${id(name)})`;
  return (
    <div ref={rootRef} className="verdant-lantern" data-testid="verdant-lantern">
      <span className="verdant-glow verdant-glow--wash" />
      <span className="verdant-glow verdant-glow--mid" />
      <span className="verdant-glow verdant-glow--flare" />
      <span className="verdant-shafts" />
      <div className="verdant-lantern-pivot">
        <svg viewBox="-80 -130 160 260" className="monsoon-lantern-svg" fill="none">
          <defs>
            <radialGradient id={id("paper")} gradientUnits="userSpaceOnUse" cx="0" cy="12" r="88">
              <stop offset="0" stopColor="var(--vd-paper-core)" />
              <stop offset="0.38" stopColor="var(--vd-paper-warm)" />
              <stop offset="0.76" stopColor="var(--vd-paper-amber)" />
              <stop offset="1" stopColor="var(--vd-paper-edge)" />
            </radialGradient>
            <linearGradient id={id("turn")} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="var(--vd-paper-edge)" stopOpacity="0.75" />
              <stop offset="0.24" stopColor="var(--vd-paper-edge)" stopOpacity="0" />
              <stop offset="0.76" stopColor="var(--vd-paper-edge)" stopOpacity="0" />
              <stop offset="1" stopColor="var(--vd-paper-edge)" stopOpacity="0.75" />
            </linearGradient>
            <linearGradient id={id("lacquer")} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="var(--vd-lacquer)" />
              <stop offset="1" stopColor="var(--vd-lacquer-lit)" />
            </linearGradient>
            <linearGradient id={id("brass")} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="var(--vd-brass-dark)" />
              <stop offset="0.4" stopColor="var(--vd-brass-lit)" />
              <stop offset="1" stopColor="var(--vd-brass-dark)" />
            </linearGradient>
            <radialGradient id={id("jade")} cx="0.36" cy="0.3" r="0.8">
              <stop offset="0" stopColor="var(--vd-jade-lit)" />
              <stop offset="1" stopColor="var(--vd-jade)" />
            </radialGradient>
            <clipPath id={id("clip")}>
              <path d={PAPER.body} />
            </clipPath>
          </defs>

          {/* Twisted cord, running up past the top of the page */}
          <path d="M0 -700V-113" stroke="var(--vd-brass-dark)" strokeWidth="2.6" />
          <path d="M0 -700V-113" stroke="var(--vd-brass-lit)" strokeWidth="1.4" strokeDasharray="3 4" opacity="0.55" />
          <circle cy="-109" r="4.5" stroke={url("brass")} strokeWidth="2.2" />

          {/* Paper: pleats fall into soft shade along each rib */}
          <path d={PAPER.body} fill={url("paper")} />
          <g clipPath={url("clip")}>
            <path d={PAPER.panels} fill="var(--vd-paper-edge)" opacity="0.07" />
            <path d={PAPER.ribs} stroke="var(--vd-paper-amber)" strokeWidth="7" opacity="0.3" />
            <path d={PAPER.fibres} stroke="var(--vd-paper-edge)" strokeWidth="0.6" opacity="0.26" />
            <path d={PAPER.hoops} stroke="var(--vd-frame)" strokeWidth="0.6" opacity="0.3" />
            <path d={PAPER.body} fill={url("turn")} />
          </g>
          <path d={PAPER.ribs} stroke="var(--vd-frame)" strokeWidth="0.9" opacity="0.6" />

          {/* Lacquer cap with brass edges */}
          <path d={EAVE} fill={url("lacquer")} stroke={url("brass")} strokeWidth="1.3" strokeLinejoin="round" />
          <path d={CROWN} fill={url("lacquer")} stroke={url("brass")} strokeWidth="1.1" strokeLinejoin="round" />
          <path d={`M${-RIM + 1} ${-CUT}H${RIM - 1}`} stroke="var(--vd-brass-lit)" strokeWidth="2.2" strokeLinecap="round" />

          {/* Lacquer foot, brass collar, jade bead */}
          <path
            d={`M${-RIM + 1} ${CUT}H${RIM - 1}Q${RIM - 6} ${CUT + 9} 9 ${CUT + 11}H-9Q${-RIM + 6} ${CUT + 9} ${-RIM + 1} ${CUT}Z`}
            fill={url("lacquer")}
            stroke={url("brass")}
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <circle cy={CUT + 19} r="7" fill={url("jade")} />
          <path d={`M-5 ${CUT + 12}H5M-5 ${CUT + 26.5}H5`} stroke="var(--vd-brass-lit)" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <span className="verdant-glow verdant-glow--core" />
        {/* Painted over the glow, so the ink reads as shadow on lit paper */}
        <svg viewBox="-80 -130 160 260" className="monsoon-lantern-svg" fill="none">
          <path d={PAPER.sprigStem} stroke="var(--vd-ink)" strokeWidth="1.5" strokeLinecap="round" opacity="0.62" />
          <path d={PAPER.sprig} fill="var(--vd-ink)" opacity="0.56" />
        </svg>
        <svg viewBox="-20 0 40 84" className="verdant-tassel" fill="none">
          <path d="M0 -3V7" stroke="var(--vd-brass-lit)" strokeWidth="1.6" />
          <path d="M-5 15Q-6 6 0 6T5 15Z" fill="var(--vd-tassel)" />
          <path d="M-5 14.5H5" stroke="var(--vd-brass-lit)" strokeWidth="2" strokeLinecap="round" />
          <path d={STRANDS} transform="translate(0 16)" stroke="var(--vd-tassel)" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}
