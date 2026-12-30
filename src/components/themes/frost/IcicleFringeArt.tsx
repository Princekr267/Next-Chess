import type { Icicle, IcicleFringe } from "@/lib/themes/frost/icicles";
import "./icicles.css";

function IcicleShape({ ice, idPrefix }: { ice: Icicle; idPrefix: string }) {
  return (
    <>
      <path d={ice.body} fill={`url(#${idPrefix}-glass)`} />
      <path d={ice.body} fill={`url(#${idPrefix}-depth)`} />
      <path d={ice.shine} className="icicle-shine" />
    </>
  );
}

/**
 * One icicle as a picture of its own, so it can move without the whole fringe
 * being drawn again. It borrows its ice from the fringe with the same prefix.
 */
export function LoneIcicleArt({ ice, width, height, idPrefix }: { ice: Icicle; width: number; height: number; idPrefix: string }) {
  return (
    <svg viewBox={`${ice.x - width / 2} 0 ${width} ${height}`} className="icicle-art" aria-hidden="true">
      <IcicleShape ice={ice} idPrefix={idPrefix} />
    </svg>
  );
}

/** Glassy icicles under a snowy ledge. Purely decorative and static. */
export function IcicleFringeArt({
  fringe,
  width,
  height,
  idPrefix,
  omit,
  stretch = false,
}: {
  fringe: IcicleFringe;
  width: number;
  height: number;
  idPrefix: string;
  /** Icicles drawn separately with `LoneIcicleArt`. */
  omit?: ReadonlySet<number>;
  /** Fit the box exactly instead of cropping, for cards of any width. */
  stretch?: boolean;
}) {
  const glass = `${idPrefix}-glass`;
  const depth = `${idPrefix}-depth`;
  const snow = `${idPrefix}-snow`;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio={stretch ? "none" : "xMidYMin slice"}
      className="icicle-art"
      aria-hidden="true"
    >
      <defs>
        {/* Clear ice: bright rims, dark refracted core, one hard highlight. */}
        <linearGradient id={glass} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="var(--icicle-rim)" stopOpacity="0.95" />
          <stop offset="0.2" stopColor="var(--icicle-core)" stopOpacity="0.5" />
          <stop offset="0.5" stopColor="var(--icicle-body)" stopOpacity="0.55" />
          <stop offset="0.8" stopColor="var(--icicle-core)" stopOpacity="0.72" />
          <stop offset="1" stopColor="var(--icicle-rim)" stopOpacity="0.8" />
        </linearGradient>
        {/* Milky where it freezes to the ledge, clear toward the tip. */}
        <linearGradient id={depth} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--icicle-milk)" stopOpacity="0.9" />
          <stop offset="0.38" stopColor="var(--icicle-milk)" stopOpacity="0.22" />
          <stop offset="0.8" stopColor="var(--icicle-milk)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--icicle-rim)" stopOpacity="0.75" />
        </linearGradient>
        <linearGradient id={snow} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--icicle-snow)" />
          <stop offset="0.62" stopColor="var(--icicle-snow)" />
          <stop offset="1" stopColor="var(--icicle-snow-shade)" />
        </linearGradient>
      </defs>
      {fringe.icicles.map((ice, i) =>
        omit?.has(i) ? null : <IcicleShape key={ice.x} ice={ice} idPrefix={idPrefix} />,
      )}
      <path d={fringe.ledge} fill={`url(#${snow})`} />
      <path d={fringe.lip} className="icicle-lip" />
    </svg>
  );
}
