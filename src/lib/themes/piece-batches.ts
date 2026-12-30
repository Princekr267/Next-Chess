import type * as ThreeNamespace from "three";

export interface PlacedPiece {
  /** Pieces with the same kind share their shapes and materials. */
  kind: string;
  group: ThreeNamespace.Group;
}

export interface PieceBatches {
  meshes: ThreeNamespace.InstancedMesh[];
  /** Call after moving a piece's group. */
  sync: (group: ThreeNamespace.Group) => void;
  dispose: () => void;
}

/** How far a turned profile may stray from its curve, in board units: a fraction of a pixel. */
const PROFILE_SLACK = 0.0008;

/** Drops the points of a smooth profile that sit on a straight line between their neighbours. */
export function simplifyProfile<P extends { x: number; y: number }>(points: readonly P[], slack = PROFILE_SLACK): P[] {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last || points.length < 3) return [...points];
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const length = Math.hypot(dx, dy);
  let worst = 0;
  let split = 0;
  for (let i = 1; i < points.length - 1; i += 1) {
    const x = points[i]!.x - first.x;
    const y = points[i]!.y - first.y;
    const off = length > 0 ? Math.abs(dx * y - dy * x) / length : Math.hypot(x, y);
    if (off > worst) {
      worst = off;
      split = i;
    }
  }
  if (worst <= slack) return [first, last];
  return [
    ...simplifyProfile(points.slice(0, split + 1), slack).slice(0, -1),
    ...simplifyProfile(points.slice(split), slack),
  ];
}

/** A piece's body, turned from its outline without triangles too small to see. */
export function createTurnedGeometry(
  T: typeof ThreeNamespace,
  outline: readonly (readonly [number, number])[],
): ThreeNamespace.LatheGeometry {
  const curve = new T.SplineCurve(outline.map(([x, y]) => new T.Vector2(x, y)));
  const profile = curve.getPoints(48).map((v) => new T.Vector2(Math.max(0, v.x), v.y));
  return new T.LatheGeometry(simplifyProfile(profile), 32);
}

/** Bakes several placed parts into one geometry. The parts carry no textures, so UVs are dropped. */
export function mergeParts(
  T: typeof ThreeNamespace,
  parts: readonly ThreeNamespace.Mesh[],
): ThreeNamespace.BufferGeometry {
  let vertices = 0;
  let corners = 0;
  for (const { geometry } of parts) {
    const count = geometry.getAttribute("position").count;
    vertices += count;
    corners += geometry.index?.count ?? count;
  }
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const index = new Uint32Array(corners);
  const point = new T.Vector3();
  const turn = new T.Matrix3();
  let v = 0;
  let c = 0;
  for (const part of parts) {
    part.updateMatrix();
    turn.getNormalMatrix(part.matrix);
    const from = part.geometry.getAttribute("position");
    const facing = part.geometry.getAttribute("normal");
    for (let i = 0; i < from.count; i += 1) {
      point.fromBufferAttribute(from, i).applyMatrix4(part.matrix).toArray(position, (v + i) * 3);
      point.fromBufferAttribute(facing, i).applyNormalMatrix(turn).toArray(normal, (v + i) * 3);
    }
    const order = part.geometry.index;
    const count = order?.count ?? from.count;
    for (let i = 0; i < count; i += 1) index[c + i] = v + (order ? order.getX(i) : i);
    v += from.count;
    c += count;
  }
  const merged = new T.BufferGeometry();
  merged.setAttribute("position", new T.BufferAttribute(position, 3));
  merged.setAttribute("normal", new T.BufferAttribute(normal, 3));
  merged.setIndex(new T.BufferAttribute(index, 1));
  return merged;
}

/**
 * Draws a whole chess set in a few calls instead of one per part, which is what
 * weighs on built-in graphics. The groups stay out of the scene and only say
 * where each piece stands.
 */
export function batchPieces(T: typeof ThreeNamespace, pieces: readonly PlacedPiece[]): PieceBatches {
  const kinds = new Map<string, ThreeNamespace.Group[]>();
  for (const { kind, group } of pieces) {
    const same = kinds.get(kind);
    if (same) same.push(group);
    else kinds.set(kind, [group]);
  }

  const meshes: ThreeNamespace.InstancedMesh[] = [];
  const slots = new Map<ThreeNamespace.Group, { index: number; meshes: ThreeNamespace.InstancedMesh[] }>();
  for (const groups of kinds.values()) {
    const byMaterial = new Map<ThreeNamespace.Material, ThreeNamespace.Mesh[]>();
    for (const child of groups[0]!.children) {
      const part = child as ThreeNamespace.Mesh<ThreeNamespace.BufferGeometry, ThreeNamespace.Material>;
      const same = byMaterial.get(part.material);
      if (same) same.push(part);
      else byMaterial.set(part.material, [part]);
    }
    const own: ThreeNamespace.InstancedMesh[] = [];
    for (const [material, parts] of byMaterial) {
      const mesh = new T.InstancedMesh(mergeParts(T, parts), material, groups.length);
      mesh.castShadow = parts.some((part) => part.castShadow);
      mesh.receiveShadow = true;
      // The set fills the board, so there is never a view that misses it.
      mesh.frustumCulled = false;
      // Drawn first, so the board is not shaded where a piece hides it.
      mesh.renderOrder = -1;
      own.push(mesh);
    }
    meshes.push(...own);
    groups.forEach((group, index) => slots.set(group, { index, meshes: own }));
  }

  const sync = (group: ThreeNamespace.Group) => {
    const slot = slots.get(group);
    if (!slot) return;
    group.updateMatrix();
    for (const mesh of slot.meshes) {
      mesh.setMatrixAt(slot.index, group.matrix);
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
  for (const { group } of pieces) sync(group);

  return {
    meshes,
    sync,
    dispose() {
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.dispose();
      }
    },
  };
}
