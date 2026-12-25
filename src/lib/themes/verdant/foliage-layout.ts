import type { BladeKind } from "./blade-shader";

export type BladeDepth = "far" | "mid" | "near";

export interface BladePlacement {
  id: string;
  depth: BladeDepth;
  kind: BladeKind;
  /** Stem position, as a percentage of the scene. */
  x: number;
  y: number;
  length: number;
  width: number;
  /** 0 hangs down, negative reaches right, positive reaches left. */
  rotation: number;
  /** Degrees the blade curves from stem to tip at rest. */
  arc: number;
  /** 0 stiff, 1 supple. */
  flex: number;
}

/** Lantern position as a share of the scene. */
export const LANTERN_AT = { x: 0.89, y: 0.2 } as const;

/** Painted back to front. Stems sit off screen; the middle is left clear for text. */
export const FOLIAGE: readonly BladePlacement[] = [
  { id: "f-l1", depth: "far", kind: "fern", x: -2, y: 20, length: 250, width: 110, rotation: -70, arc: -34, flex: 0.8 },
  { id: "f-l2", depth: "far", kind: "banana", x: -3, y: 58, length: 270, width: 78, rotation: -112, arc: 46, flex: 0.6 },
  { id: "f-l3", depth: "far", kind: "fern", x: 4, y: 104, length: 260, width: 120, rotation: -158, arc: 40, flex: 0.8 },
  { id: "f-r1", depth: "far", kind: "fern", x: 102, y: 38, length: 240, width: 108, rotation: 74, arc: 36, flex: 0.8 },
  { id: "f-r2", depth: "far", kind: "banana", x: 103, y: 70, length: 290, width: 82, rotation: 118, arc: -48, flex: 0.6 },
  { id: "f-r3", depth: "far", kind: "fern", x: 95, y: 104, length: 250, width: 116, rotation: 156, arc: -36, flex: 0.8 },

  { id: "m-l1", depth: "mid", kind: "fern", x: -2, y: 4, length: 330, width: 150, rotation: -58, arc: -30, flex: 0.9 },
  { id: "m-l2", depth: "mid", kind: "taro", x: -1.5, y: 33, length: 215, width: 168, rotation: -62, arc: -26, flex: 0.45 },
  { id: "m-l3", depth: "mid", kind: "banana", x: -2, y: 88, length: 340, width: 104, rotation: -138, arc: 58, flex: 0.6 },
  { id: "m-r1", depth: "mid", kind: "taro", x: 101.5, y: 55, length: 210, width: 166, rotation: 70, arc: 24, flex: 0.45 },
  { id: "m-r2", depth: "mid", kind: "banana", x: 102, y: 92, length: 330, width: 100, rotation: 136, arc: -56, flex: 0.6 },
  { id: "m-r3", depth: "mid", kind: "fern", x: 97, y: 103, length: 270, width: 126, rotation: 170, arc: -44, flex: 0.9 },

  { id: "n-l", depth: "near", kind: "taro", x: -7, y: 70, length: 330, width: 262, rotation: -96, arc: -20, flex: 0.4 },
  { id: "n-r", depth: "near", kind: "banana", x: 105, y: 78, length: 380, width: 124, rotation: 98, arc: 34, flex: 0.55 },
  { id: "n-t", depth: "near", kind: "fern", x: 12, y: -6, length: 270, width: 128, rotation: -18, arc: 26, flex: 0.9 },
];
