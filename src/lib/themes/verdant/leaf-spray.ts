import { shadeBlade, type BladeKind } from "./blade-shader";

export interface SprayLeaf {
  kind: BladeKind;
  /** Stem position in the spray's 120 x 120 box. */
  x: number;
  y: number;
  length: number;
  width: number;
  rotation: number;
  arc: number;
}

export const SPRAY_BOX = 120;
const SLICES = 22;
const RAD = Math.PI / 180;

/** Small still sprig for a card's corner, lit from the upper right. */
export function paintSpray(canvas: HTMLCanvasElement, leaves: readonly SprayLeaf[], pixels: number): boolean {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  canvas.width = canvas.height = Math.round(pixels);
  const density = pixels / SPRAY_BOX;
  leaves.forEach((leaf, index) => {
    const a = -(leaf.rotation + leaf.arc * 0.4) * RAD;
    const local = (x: number, y: number): [number, number] => [
      x * Math.cos(a) - y * Math.sin(a),
      x * Math.sin(a) + y * Math.cos(a),
    ];
    const job = shadeBlade({
      seed: 331 + index * 97 + Math.round(leaf.length),
      kind: leaf.kind,
      length: leaf.length * density,
      width: leaf.width * density,
      light: local(0.62, -0.78),
      sky: local(0, -1),
      glow: 0.86,
      haze: 0,
      tone: 1.04,
      blur: 0,
      beads: leaf.kind === "fern" ? 6 : 13,
    });
    let result = job.next();
    while (!result.done) result = job.next();
    const { width, height, stemRow, colour } = result.value;
    const sprite = document.createElement("canvas");
    sprite.width = width;
    sprite.height = height;
    const paint = sprite.getContext("2d");
    if (!paint) return;
    const image = paint.createImageData(width, height);
    image.data.set(colour);
    paint.putImageData(image, 0, 0);

    const rows = height / SLICES;
    let x = leaf.x * density + stemRow * Math.sin(leaf.rotation * RAD);
    let y = leaf.y * density - stemRow * Math.cos(leaf.rotation * RAD);
    for (let k = 0; k < SLICES; k += 1) {
      const u = Math.max(0, (k * rows - stemRow) / (leaf.length * density));
      const angle = (leaf.rotation + leaf.arc * u) * RAD;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      ctx.setTransform(cos, sin, -sin, cos, x, y);
      const tail = Math.min(rows + 1.5, height - k * rows);
      ctx.drawImage(sprite, 0, k * rows, width, tail, -width / 2, 0, width, tail);
      x += -sin * rows;
      y += cos * rows;
    }
  });
  return true;
}
