import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { createFrameGate } from "./frame-gate";
import { batchPieces, createTurnedGeometry, simplifyProfile } from "./piece-batches";

const wood = new THREE.MeshStandardMaterial();
const felt = new THREE.MeshStandardMaterial();

function piece(x: number): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), wood);
  body.castShadow = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), wood);
  head.position.y = 2;
  head.castShadow = true;
  group.add(body, head, new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), felt));
  group.position.x = x;
  return group;
}

describe("batchPieces", () => {
  it("draws pieces of one kind together, each part where it belongs", () => {
    const groups = [piece(3), piece(-3)];
    const { meshes } = batchPieces(THREE, groups.map((group) => ({ kind: "p", group })));
    expect(meshes).toHaveLength(2);
    const body = meshes.find((mesh) => mesh.material === wood)!;
    expect(body.count).toBe(2);
    expect(body.castShadow).toBe(true);
    expect(meshes.find((mesh) => mesh.material === felt)!.castShadow).toBe(false);
    body.geometry.computeBoundingBox();
    expect(body.geometry.boundingBox!.min.y).toBeCloseTo(-0.5);
    expect(body.geometry.boundingBox!.max.y).toBeCloseTo(2.5);
    expect(body.geometry.index!.count).toBe(72);
  });

  it("moves only the piece that was synced", () => {
    const groups = [piece(3), piece(-3)];
    const { meshes, sync } = batchPieces(THREE, groups.map((group) => ({ kind: "p", group })));
    groups[1]!.position.set(1, 5, 2);
    sync(groups[1]!);
    const at = (i: number) => {
      const matrix = new THREE.Matrix4();
      meshes[0]!.getMatrixAt(i, matrix);
      return new THREE.Vector3().setFromMatrixPosition(matrix).toArray();
    };
    expect(at(0)).toEqual([3, 0, 0]);
    expect(at(1)).toEqual([1, 5, 2]);
  });
});

describe("turned pieces", () => {
  it("keeps every corner of a profile and drops the points between", () => {
    const line = [0, 1, 2, 3, 4].map((x) => ({ x, y: 0 }));
    expect(simplifyProfile(line)).toEqual([line[0], line[4]]);
    const bent = [...line, { x: 4, y: 1 }, { x: 4, y: 2 }];
    expect(simplifyProfile(bent)).toEqual([line[0], line[4], { x: 4, y: 2 }]);
  });

  it("stays within a hair of the full outline", () => {
    const geometry = createTurnedGeometry(THREE, [[0, 0], [0.24, 0], [0.14, 0.19], [0.09, 0.4], [0, 0.46]]);
    geometry.computeBoundingBox();
    expect(geometry.boundingBox!.max.y).toBeCloseTo(0.46, 2);
    expect(geometry.boundingBox!.max.x).toBeGreaterThan(0.23);
  });
});

describe("createFrameGate", () => {
  it("waits for the last frame to finish before letting another through", () => {
    let status = 1;
    const gl = {
      TIMEOUT_EXPIRED: 1,
      SYNC_GPU_COMMANDS_COMPLETE: 2,
      fenceSync: vi.fn(() => ({})),
      clientWaitSync: () => status,
      deleteSync: vi.fn(),
      flush: vi.fn(),
    };
    const gate = createFrameGate(gl as unknown as WebGL2RenderingContext);
    expect(gate.ready()).toBe(true);
    gate.sent();
    expect(gate.ready()).toBe(false);
    status = 0;
    expect(gate.ready()).toBe(true);
    expect(gl.deleteSync).toHaveBeenCalledTimes(1);
  });
});
