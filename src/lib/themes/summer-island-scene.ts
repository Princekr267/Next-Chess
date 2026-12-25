import type * as ThreeNamespace from "three";
import {
  algebraicToCoords,
  SCRIPTED_OPENING_MOVES,
  SUMMER_CHESS_COLORS,
} from "./summer-island-config";

import { createSlabGeometry } from "./slab-geometry";
import type { SunCyclePalette } from "./sun-cycle";

export interface SummerIslandSceneHandle {
  scene: ThreeNamespace.Scene;
  update: (
    elapsedSec: number,
    dtSec: number,
    pointerX: number,
    pointerY: number,
    progress: number,
    reducedMotion: boolean,
    sun?: SunCyclePalette,
    lowPower?: boolean,
  ) => void;
  /** `exit` 0..1 lifts the camera overhead as the playable board takes over. */
  cam: (
    camera: ThreeNamespace.PerspectiveCamera,
    progress: number,
    pullback: number,
    exit?: number,
  ) => void;
  dispose: () => void;
}

const SQUARE_SIZE = 0.62;
const BOARD_SPAN = SQUARE_SIZE * 8; // 4.96
const BOARD_SURFACE_Y = 0.24;

// Centered hero choreography:
// 0..0.16: Elevated centered 3/4 view of the full Staunton chessboard
// 0.42..0.58: Low close-up sweeping over the center Italian Game battle
// 0.84..1.0: Golden-hour low diagonal framing King, Queen, Knights & long cast shadows
const CAMERA_POSITIONS: readonly [
  readonly [number, number, number],
  readonly [number, number, number],
  readonly [number, number, number],
] = [
  [0.0, 5.2, 10.6],
  [-2.6, 3.1, 5.4],
  [4.8, 2.35, 5.2],
];

const CAMERA_TARGETS: readonly [
  readonly [number, number, number],
  readonly [number, number, number],
  readonly [number, number, number],
] = [
  [0, 0.32, 0],
  [0, 0.52, -0.15],
  [0.15, 0.62, 0.15],
];

function lerp(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

/** Softer than smoothstep: the camera also starts and stops accelerating gently. */
function glide(p: number, edge0: number, edge1: number): number {
  const x = Math.min(1, Math.max(0, (p - edge0) / (edge1 - edge0)));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function mixTriples(
  triples: readonly [
    readonly [number, number, number],
    readonly [number, number, number],
    readonly [number, number, number],
  ],
  u: number,
  v: number,
): [number, number, number] {
  return [
    lerp(lerp(triples[0][0], triples[1][0], u), triples[2][0], v),
    lerp(lerp(triples[0][1], triples[1][1], u), triples[2][1], v),
    lerp(lerp(triples[0][2], triples[1][2], u), triples[2][2], v),
  ];
}

export function computeIslandCameraPose(
  progress: number,
  pullback: number,
): { position: [number, number, number]; target: [number, number, number] } {
  const u = glide(progress, 0.08, 0.46);
  const v = glide(progress, 0.54, 0.92);
  const pos = mixTriples(CAMERA_POSITIONS, u, v);
  const target = mixTriples(CAMERA_TARGETS, u, v);
  return {
    position: [
      target[0] + (pos[0] - target[0]) * pullback,
      target[1] + (pos[1] - target[1]) * pullback,
      target[2] + (pos[2] - target[2]) * pullback,
    ],
    target,
  };
}

/** Maps 0-indexed [file, rank] (a1 = [0, 0]) to centered board world [x, z]. */
function boardCoordsToWorld(file: number, rank: number): [number, number] {
  return [
    (file - 3.5) * SQUARE_SIZE,
    (3.5 - rank) * SQUARE_SIZE,
  ];
}

/**
 * Pure Three.js factory for the centered Summer 3D Staunton chessboard centerpiece.
 * Uses modern Three.js color management (`SRGBColorSpace`, physical light units,
 * and `colorspace_fragment`), with full resource tracking and `dispose()`.
 */
export function createSummerIslandScene(T: typeof ThreeNamespace): SummerIslandSceneHandle {
  const scene = new T.Scene();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <TItem extends { dispose: () => void }>(item: TItem): TItem => {
    disposables.push(item);
    return item;
  };

  // Three-point sunlit courtyard lighting (scaled for modern physical units)
  const hemi = new T.HemisphereLight(
    SUMMER_CHESS_COLORS.hemiSkyMorning,
    SUMMER_CHESS_COLORS.hemiGround,
    1.85,
  );
  scene.add(hemi);

  const keyLight = new T.DirectionalLight(SUMMER_CHESS_COLORS.lightMorning, 3.6);
  keyLight.position.set(7.5, 9.5, 5.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  Object.assign(keyLight.shadow.camera, {
    left: -5.2,
    right: 5.2,
    top: 5.2,
    bottom: -5.2,
    near: 1,
    far: 28,
  });
  keyLight.shadow.bias = -0.00045;
  keyLight.shadow.normalBias = 0.015;
  scene.add(keyLight);

  const rimLight = new T.DirectionalLight(SUMMER_CHESS_COLORS.rimMorning, 1.15);
  rimLight.position.set(-7.5, 4.2, -6.5);
  scene.add(rimLight);

  const makeStdMat = (
    color: number,
    options?: ThreeNamespace.MeshStandardMaterialParameters,
  ): ThreeNamespace.MeshStandardMaterial =>
    track(
      new T.MeshStandardMaterial({
        color,
        roughness: 0.55,
        metalness: 0.04,
        ...options,
      }),
    );

  const makeMesh = (
    geometry: ThreeNamespace.BufferGeometry,
    material: ThreeNamespace.Material | ThreeNamespace.Material[],
    x = 0,
    y = 0,
    z = 0,
    castShadow = true,
  ): ThreeNamespace.Mesh => {
    const mesh = new T.Mesh(track(geometry), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    return mesh;
  };

  const makeCanvasTex = (
    size: number,
    draw: (ctx: CanvasRenderingContext2D, w: number) => void,
    isColor = true,
  ): ThreeNamespace.CanvasTexture => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (ctx) draw(ctx, size);
    const tex = track(new T.CanvasTexture(canvas));
    if (isColor) {
      tex.colorSpace = T.SRGBColorSpace;
    }
    return tex;
  };

  /** 0..1: how far the board has turned to face the reader squarely. */
  let squareUp = 0;
  /** Camera angle around the board, so the light can follow the view. */
  let viewYaw = 0;
  const world = new T.Group();
  scene.add(world);

  // Subtle sunlit reflecting water disc well below the board (understated architectural calm)
  const waterUniforms = {
    uTime: { value: 0 },
    uDeep: { value: new T.Color(SUMMER_CHESS_COLORS.waterDeep) },
    uShallow: { value: new T.Color(SUMMER_CHESS_COLORS.waterShallow) },
    uGlint: { value: new T.Color(SUMMER_CHESS_COLORS.waterGlint) },
    uGlintStrength: { value: 0.34 },
  };
  const waterMat = track(
    new T.ShaderMaterial({
      uniforms: waterUniforms,
      transparent: true,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uDeep;
        uniform vec3 uShallow;
        uniform vec3 uGlint;
        uniform float uGlintStrength;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float d = length(p);
          // Rounded square SDF around the tiered island plinth (half-size ~0.46 in UV space)
          vec2 ap = abs(p) - vec2(0.455);
          float dBox = length(max(ap, 0.0)) + min(max(ap.x, ap.y), 0.0);
          // Gentle lapping waves radiating outward from the island base
          float wave = 0.5 + 0.5 * sin(dBox * 36.0 - uTime * 1.45);
          float waveBand = (1.0 - smoothstep(0.0, 0.42, max(0.0, dBox))) * smoothstep(-0.02, 0.02, dBox);
          // Thin animated foam ring hugging the plinth edge
          float foamOffset = 0.012 + 0.008 * sin(uTime * 1.2 + atan(p.y, p.x) * 3.0);
          float foam = (1.0 - smoothstep(0.0, 0.022, abs(dBox - foamOffset))) * smoothstep(-0.01, 0.005, dBox);
          // Sun-cycle tinted caustic glints on the water
          vec2 q = p * 5.2;
          float r = 0.0;
          for (int i = 0; i < 3; i++) {
            q += vec2(sin(q.y * 1.15 + uTime * 0.55), cos(q.x * 1.05 - uTime * 0.5)) * 0.42;
            r += 1.0 - abs(sin(q.x) * cos(q.y));
          }
          float c = pow(max(0.0, clamp(r / 3.0, 0.0, 1.0)), 8.0);
          vec3 col = mix(uDeep, uShallow, smoothstep(0.08, 0.92, d));
          col = mix(col, mix(uShallow, uGlint, 0.45), wave * waveBand * 0.24);
          col = mix(col, mix(vec3(0.96, 0.98, 1.0), uGlint, 0.35), foam * 0.4);
          col += uGlint * c * uGlintStrength;
          float baseAlpha = (1.0 - smoothstep(0.62, 0.98, d)) * 0.38;
          float alpha = max(baseAlpha, foam * 0.34 * (1.0 - smoothstep(0.84, 0.98, d)));
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  const reflectingPool = makeMesh(
    new T.CircleGeometry(6.6, 64),
    waterMat,
    0,
    -0.58,
    0,
    false,
  );
  reflectingPool.rotation.x = -Math.PI / 2;
  world.add(reflectingPool);

  // Architectural limestone / travertine tiered plinth under the chessboard
  const plinthTopMat = makeStdMat(SUMMER_CHESS_COLORS.plinthTop, { roughness: 0.72, metalness: 0.02 });
  const plinthSideMat = makeStdMat(SUMMER_CHESS_COLORS.plinthSide, { roughness: 0.84, metalness: 0.02 });
  const brassMat = makeStdMat(SUMMER_CHESS_COLORS.brassTrim, { roughness: 0.28, metalness: 0.78 });

  world.add(makeMesh(createSlabGeometry(T, 6.16, 0.24, 0.26, 0.09), plinthSideMat, 0, -0.45, 0));
  world.add(makeMesh(createSlabGeometry(T, 5.9, 0.26, 0.2, 0.1), plinthTopMat, 0, -0.21, 0));

  // Tournament beveled wooden board frame + thin brushed brass inlay
  const boardGroup = new T.Group();
  world.add(boardGroup);

  const frameMat = makeStdMat(SUMMER_CHESS_COLORS.boardFrame, { roughness: 0.42, metalness: 0.06 });
  boardGroup.add(makeMesh(createSlabGeometry(T, BOARD_SPAN + 0.62, 0.28, 0.12, 0.045), frameMat, 0, 0.06, 0));
  boardGroup.add(makeMesh(new T.BoxGeometry(BOARD_SPAN + 0.14, 0.06, BOARD_SPAN + 0.14), brassMat, 0, 0.205, 0, false));

  // Procedural 1024px chessboard surface with subtle satin stone/wood grain
  const boardTex = makeCanvasTex(1024, (ctx, w) => {
    const pad = 48;
    const inner = w - pad * 2;
    const sq = inner / 8;

    ctx.fillStyle = SUMMER_CHESS_COLORS.boardFrameHex;
    ctx.fillRect(0, 0, w, w);

    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const isLight = (r + c) % 2 === 0;
        ctx.fillStyle = isLight
          ? SUMMER_CHESS_COLORS.boardLightHex
          : SUMMER_CHESS_COLORS.boardDarkHex;
        const x = pad + c * sq;
        const y = pad + r * sq;
        ctx.fillRect(x, y, sq, sq);

        // Subtle deterministic grain streaks
        ctx.fillStyle = isLight ? "rgba(180, 152, 112, 0.08)" : "rgba(255, 252, 245, 0.05)";
        for (let g = 0; g < 6; g += 1) {
          const gy = y + (((r * 17 + c * 29 + g * 19) % 100) / 100) * sq;
          ctx.fillRect(x, gy, sq, 1.5);
        }
      }
    }

    // Refined coordinates along outer border
    ctx.fillStyle = SUMMER_CHESS_COLORS.boardCoordHex;
    ctx.font = "600 22px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const files = "abcdefgh";
    for (let i = 0; i < 8; i += 1) {
      const fx = pad + (i + 0.5) * sq;
      ctx.fillText(files[i], fx, w - pad / 2 + 1);
      ctx.fillText(files[i], fx, pad / 2 - 1);
      const ry = pad + (7 - i + 0.5) * sq;
      ctx.fillText(String(i + 1), pad / 2, ry);
      ctx.fillText(String(i + 1), w - pad / 2, ry);
    }
  });
  boardTex.wrapS = boardTex.wrapT = T.ClampToEdgeWrapping;
  boardTex.anisotropy = 4;

  const boardTopMat = makeStdMat(0xffffff, { map: boardTex, roughness: 0.36, metalness: 0.05 });
  boardGroup.add(
    makeMesh(
      new T.BoxGeometry(BOARD_SPAN + 0.44, 0.04, BOARD_SPAN + 0.44),
      [frameMat, frameMat, boardTopMat, frameMat, frameMat, frameMat],
      0,
      0.22,
      0,
      false,
    ),
  );

  // Classic Staunton piece silhouettes via LatheGeometry + sculpted Knight ExtrudeGeometry
  const makeLathe = (pts: readonly [number, number][]): ThreeNamespace.LatheGeometry => {
    const curve = new T.SplineCurve(pts.map(([x, y]) => new T.Vector2(x, y)));
    const sampled = curve.getPoints(36).map((v) => new T.Vector2(Math.max(0, v.x), v.y));
    return track(new T.LatheGeometry(sampled, 40));
  };

  const stauntonBase: readonly [number, number][] = [
    [0, 0],
    [0.24, 0],
    [0.245, 0.03],
    [0.22, 0.075],
    [0.195, 0.11],
    [0.21, 0.13],
    [0.14, 0.19],
  ];

  const pawnBodyGeo = makeLathe([
    ...stauntonBase,
    [0.088, 0.36],
    [0.135, 0.41],
    [0.135, 0.44],
    [0.078, 0.465],
    [0, 0.465],
  ]);
  const rookBodyGeo = makeLathe([
    ...stauntonBase,
    [0.13, 0.38],
    [0.125, 0.52],
    [0.175, 0.59],
    [0.185, 0.65],
    [0.12, 0.65],
    [0.12, 0.58],
    [0, 0.58],
  ]);
  const knightBaseGeo = makeLathe([
    ...stauntonBase,
    [0.13, 0.24],
    [0, 0.24],
  ]);
  const bishopBodyGeo = makeLathe([
    ...stauntonBase,
    [0.095, 0.38],
    [0.082, 0.52],
    [0.155, 0.56],
    [0.15, 0.595],
    [0.085, 0.625],
    [0, 0.625],
  ]);
  const queenBodyGeo = makeLathe([
    ...stauntonBase,
    [0.112, 0.39],
    [0.09, 0.6],
    [0.165, 0.65],
    [0.158, 0.69],
    [0.092, 0.72],
    [0.165, 0.85],
    [0.125, 0.87],
    [0.06, 0.88],
    [0, 0.88],
  ]);
  const kingBodyGeo = makeLathe([
    ...stauntonBase,
    [0.118, 0.42],
    [0.094, 0.66],
    [0.172, 0.71],
    [0.168, 0.755],
    [0.1, 0.785],
    [0.162, 0.91],
    [0.12, 0.98],
    [0.04, 1.0],
    [0, 1.0],
  ]);

  // Genuine sculpted horse-head Knight silhouette
  const horseShape = new T.Shape();
  horseShape.moveTo(-0.11, 0.0);
  horseShape.quadraticCurveTo(-0.14, 0.16, -0.09, 0.3);
  horseShape.quadraticCurveTo(-0.04, 0.4, 0.02, 0.46);
  horseShape.lineTo(0.05, 0.53);
  horseShape.lineTo(0.095, 0.45);
  horseShape.quadraticCurveTo(0.16, 0.41, 0.21, 0.31);
  horseShape.quadraticCurveTo(0.24, 0.25, 0.19, 0.22);
  horseShape.quadraticCurveTo(0.13, 0.22, 0.08, 0.25);
  horseShape.quadraticCurveTo(0.06, 0.18, 0.11, 0.09);
  horseShape.lineTo(0.12, 0.0);
  horseShape.closePath();

  const knightHeadGeo = track(
    new T.ExtrudeGeometry(horseShape, {
      depth: 0.13,
      bevelEnabled: true,
      bevelSize: 0.032,
      bevelThickness: 0.055,
      bevelSegments: 4,
      curveSegments: 16,
    }),
  );
  knightHeadGeo.translate(-0.02, 0.21, -0.065);

  const sharedGeos = {
    pawnHead: track(new T.SphereGeometry(0.118, 28, 22)),
    rookMerlon: track(new T.BoxGeometry(0.078, 0.115, 0.068)),
    bishopHead: track(new T.SphereGeometry(0.115, 28, 22)),
    bishopCollar: track(new T.TorusGeometry(0.118, 0.018, 12, 24)),
    bishopTip: track(new T.SphereGeometry(0.036, 14, 12)),
    queenPearl: track(new T.SphereGeometry(0.032, 12, 10)),
    queenFinial: track(new T.SphereGeometry(0.056, 16, 12)),
    kingCrossV: track(new T.BoxGeometry(0.044, 0.19, 0.042)),
    kingCrossH: track(new T.BoxGeometry(0.14, 0.042, 0.042)),
    feltDisc: track(new T.CylinderGeometry(0.22, 0.22, 0.014, 28)),
  };

  const ivoryMat = makeStdMat(SUMMER_CHESS_COLORS.pieceIvory, { roughness: 0.34, metalness: 0.04 });
  const tealMat = makeStdMat(SUMMER_CHESS_COLORS.pieceTeal, { roughness: 0.36, metalness: 0.08 });
  const feltIvoryMat = makeStdMat(SUMMER_CHESS_COLORS.pieceFeltIvory, { roughness: 0.92, metalness: 0 });
  const feltTealMat = makeStdMat(SUMMER_CHESS_COLORS.pieceFeltTeal, { roughness: 0.92, metalness: 0 });

  type PieceType = "p" | "r" | "n" | "b" | "q" | "k";
  const buildStauntonPiece = (type: PieceType, isBlack: boolean): ThreeNamespace.Group => {
    const group = new T.Group();
    const mat = isBlack ? tealMat : ivoryMat;

    const add = (
      geo: ThreeNamespace.BufferGeometry,
      x = 0,
      y = 0,
      z = 0,
      scale?: [number, number, number],
      rot?: [number, number, number],
    ) => {
      const m = new T.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (scale) m.scale.set(scale[0], scale[1], scale[2]);
      if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    };

    const felt = new T.Mesh(sharedGeos.feltDisc, isBlack ? feltTealMat : feltIvoryMat);
    felt.position.y = 0.007;
    felt.receiveShadow = true;
    group.add(felt);

    if (type === "p") {
      add(pawnBodyGeo);
      add(sharedGeos.pawnHead, 0, 0.56, 0);
    } else if (type === "r") {
      add(rookBodyGeo);
      for (let i = 0; i < 6; i += 1) {
        const ang = (i * Math.PI * 2) / 6;
        add(
          sharedGeos.rookMerlon,
          Math.cos(ang) * 0.148,
          0.705,
          Math.sin(ang) * 0.148,
          undefined,
          [0, -ang + Math.PI / 2, 0],
        );
      }
    } else if (type === "n") {
      add(knightBaseGeo);
      const head = new T.Mesh(knightHeadGeo, mat);
      head.castShadow = true;
      head.receiveShadow = true;
      // White knights face toward rank 8 (-Z), Black knights toward rank 1 (+Z)
      head.rotation.y = isBlack ? -Math.PI / 2 : Math.PI / 2;
      group.add(head);
    } else if (type === "b") {
      add(bishopBodyGeo);
      add(sharedGeos.bishopHead, 0, 0.72, 0, [0.92, 1.38, 0.92]);
      add(sharedGeos.bishopCollar, 0, 0.74, 0, undefined, [Math.PI / 4, 0, 0]);
      add(sharedGeos.bishopTip, 0, 0.905, 0);
    } else if (type === "q") {
      add(queenBodyGeo);
      for (let i = 0; i < 8; i += 1) {
        const ang = (i * Math.PI * 2) / 8;
        add(sharedGeos.queenPearl, Math.cos(ang) * 0.145, 0.875, Math.sin(ang) * 0.145);
      }
      add(sharedGeos.queenFinial, 0, 0.935, 0);
    } else if (type === "k") {
      add(kingBodyGeo);
      add(sharedGeos.kingCrossV, 0, 1.1, 0);
      add(sharedGeos.kingCrossH, 0, 1.135, 0);
    }

    return group;
  };

  // Full 32-piece starting Staunton formation mapped by algebraic square
  const backRank: readonly PieceType[] = ["r", "n", "b", "q", "k", "b", "n", "r"];
  const files = "abcdefgh";
  const pieceMap = new Map<string, ThreeNamespace.Group>();

  const placePiece = (sq: string, type: PieceType, isBlack: boolean) => {
    const [file, rank] = algebraicToCoords(sq);
    const [x, z] = boardCoordsToWorld(file, rank);
    const piece = buildStauntonPiece(type, isBlack);
    piece.position.set(x, BOARD_SURFACE_Y, z);
    boardGroup.add(piece);
    pieceMap.set(sq, piece);
  };

  for (let i = 0; i < 8; i += 1) {
    placePiece(`${files[i]}1`, backRank[i], false);
    placePiece(`${files[i]}2`, "p", false);
    placePiece(`${files[i]}7`, "p", true);
    placePiece(`${files[i]}8`, backRank[i], true);
  }

  // Ultra-subtle sunlit dust motes drifting across the warm courtyard light
  const moteCount = 36;
  const motePositions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i += 1) {
    motePositions[i * 3] = (((i * 7919) % 100) / 100 - 0.5) * 9.5;
    motePositions[i * 3 + 1] = 0.5 + (((i * 104729) % 100) / 100) * 3.8;
    motePositions[i * 3 + 2] = (((i * 1299709) % 100) / 100 - 0.5) * 9.5;
  }
  const moteGeo = track(new T.BufferGeometry());
  moteGeo.setAttribute("position", new T.BufferAttribute(motePositions, 3));
  const moteTex = makeCanvasTex(64, (ctx, w) => {
    const grad = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    grad.addColorStop(0, "rgba(255, 248, 224, 0.85)");
    grad.addColorStop(1, "rgba(255, 248, 224, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, w);
  });
  const motes = new T.Points(
    moteGeo,
    track(
      new T.PointsMaterial({
        map: moteTex,
        size: 0.11,
        transparent: true,
        opacity: 0.42,
        blending: T.AdditiveBlending,
        depthWrite: false,
        color: SUMMER_CHESS_COLORS.moteTint,
      }),
    ),
  );
  scene.add(motes);

  // Scripted legal Italian Game opening hops with thin brass landing ring
  let moveIdx = 0;
  let waitSec = 0.4;
  let activeTween: {
    piece: ThreeNamespace.Group;
    from: [number, number];
    to: [number, number];
    progress: number;
  } | null = null;
  const ripples: Array<{
    mesh: ThreeNamespace.Mesh;
    mat: ThreeNamespace.MeshBasicMaterial;
    age: number;
  }> = [];
  const rippleGeo = track(new T.RingGeometry(0.21, 0.245, 40));
  rippleGeo.rotateX(-Math.PI / 2);

  const stepOpeningSequence = (dt: number, shouldPlay: boolean) => {
    if (shouldPlay && !activeTween) {
      waitSec += dt;
      if (waitSec > 0.72) {
        waitSec = 0;
        const n = SCRIPTED_OPENING_MOVES.length;
        const k = moveIdx % (2 * n);
        moveIdx += 1;
        const forward = k < n;
        const mv = SCRIPTED_OPENING_MOVES[forward ? k : 2 * n - 1 - k];
        const fromSq = forward ? mv.from : mv.to;
        const toSq = forward ? mv.to : mv.from;
        const piece = pieceMap.get(fromSq);
        if (piece) {
          pieceMap.delete(fromSq);
          pieceMap.set(toSq, piece);
          const [tf, tr] = algebraicToCoords(toSq);
          activeTween = {
            piece,
            from: [piece.position.x, piece.position.z],
            to: boardCoordsToWorld(tf, tr),
            progress: 0,
          };
        }
      }
    }

    if (activeTween) {
      activeTween.progress = Math.min(1, activeTween.progress + dt / 0.72);
      const u = activeTween.progress;
      const e = u * u * (3 - 2 * u);
      const { piece, from, to } = activeTween;
      piece.position.x = lerp(from[0], to[0], e);
      piece.position.z = lerp(from[1], to[1], e);
      piece.position.y = BOARD_SURFACE_Y + Math.sin(Math.PI * u) * 0.42;

      if (u >= 1) {
        piece.position.y = BOARD_SURFACE_Y;
        const mat = new T.MeshBasicMaterial({
          color: SUMMER_CHESS_COLORS.rippleBrass,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
        });
        const ring = new T.Mesh(rippleGeo, mat);
        ring.position.set(piece.position.x, BOARD_SURFACE_Y + 0.008, piece.position.z);
        boardGroup.add(ring);
        ripples.push({ mesh: ring, mat, age: 0 });
        activeTween = null;
      }
    }

    for (let i = ripples.length - 1; i >= 0; i -= 1) {
      const fx = ripples[i];
      fx.age += dt;
      const s = 1 + fx.age * 1.4;
      fx.mesh.scale.set(s, 1, s);
      fx.mat.opacity = Math.max(0, 0.78 - fx.age * 1.25);
      if (fx.age > 0.65) {
        boardGroup.remove(fx.mesh);
        fx.mat.dispose();
        ripples.splice(i, 1);
      }
    }
  };

  const lightMorning = new T.Color(SUMMER_CHESS_COLORS.lightMorning);
  const lightGolden = new T.Color(SUMMER_CHESS_COLORS.lightGolden);
  const rimMorning = new T.Color(SUMMER_CHESS_COLORS.rimMorning);
  const rimGolden = new T.Color(SUMMER_CHESS_COLORS.rimGolden);
  const hemiMorning = new T.Color(SUMMER_CHESS_COLORS.hemiSkyMorning);
  const hemiGolden = new T.Color(SUMMER_CHESS_COLORS.hemiSkyGolden);

  return {
    scene,
    cam(camera, progress, pullback, exit = 0) {
      const pose = computeIslandCameraPose(progress, pullback);
      camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
      squareUp = glide(exit, 0, 0.62);
      const dx = camera.position.x - pose.target[0];
      const dz = camera.position.z - pose.target[2];
      viewYaw = Math.atan2(dx, dz) * (1 - squareUp);
      // On wide screens the playable board waits on the right, so drift that way.
      const aside = camera.aspect > 1.1 ? -2.9 : 0;
      const [x, y, z] = pose.target;
      camera.position.set(
        lerp(camera.position.x, aside, squareUp),
        lerp(camera.position.y, 11.5 * pullback, squareUp),
        lerp(camera.position.z, 1.1, squareUp),
      );
      camera.lookAt(lerp(x, aside, squareUp), lerp(y, 0, squareUp), lerp(z, 0, squareUp));
    },
    update(elapsedSec, dtSec, pointerX, pointerY, progress, reducedMotion, sun, lowPower) {
      const p = Math.min(1, Math.max(0, progress));
      // Subtle centered turntable drift + gentle pointer parallax
      world.position.y = reducedMotion ? 0 : Math.sin(elapsedSec * 0.75) * 0.04;
      const sway = reducedMotion ? 0 : Math.sin(elapsedSec * 0.16) * 0.08 + pointerX * 0.18;
      world.rotation.y = (sway - 0.14) * (1 - squareUp);
      world.rotation.x = reducedMotion ? 0 : pointerY * 0.04 * (1 - squareUp);
      waterUniforms.uTime.value = elapsedSec;
      waterUniforms.uGlintStrength.value = lowPower ? 0 : 0.36;
      motes.rotation.y = reducedMotion ? 0 : elapsedSec * 0.025;

      if (sun) {
        // The sun hangs in the sky behind the board and stays put on screen while
        // the camera orbits. Turning the light with the view keeps every shadow
        // falling away from the sun the reader can see.
        const [sunX, sunY, sunZ] = sun.keyPosition;
        const cos = Math.cos(viewYaw);
        const sin = Math.sin(viewYaw);
        keyLight.position.set(sunX * cos + sunZ * sin, sunY, sunZ * cos - sunX * sin);
        // Sky light from the reader's side keeps the shaded faces readable.
        rimLight.position.set(-sunX * 0.5 * cos + 7 * sin, 5, 7 * cos + sunX * 0.5 * sin);
        keyLight.color.set(sun.keyLight);
        keyLight.intensity = sun.keyIntensity * 1.5;
        rimLight.color.set(sun.rimLight);
        rimLight.intensity = sun.rimIntensity * 0.62;
        hemi.color.set(sun.hemiSky);
        hemi.groundColor.set(sun.hemiGround);
        // Low enough that the cast shadows read clearly.
        hemi.intensity = sun.hemiIntensity * 0.56;
        waterUniforms.uDeep.value.set(sun.waterDeep);
        waterUniforms.uShallow.value.set(sun.waterShallow);
        waterUniforms.uGlint.value.set(sun.waterGlint);
      } else {
        // Fallback time of day progression driven by scroll progress
        keyLight.position.set(lerp(7.5, 9.2, p), lerp(9.5, 3.8, p), lerp(5.5, 3.2, p));
        keyLight.color.copy(lightMorning).lerp(lightGolden, p);
        rimLight.color.copy(rimMorning).lerp(rimGolden, p);
        hemi.color.copy(hemiMorning).lerp(hemiGolden, p);
      }

      stepOpeningSequence(dtSec, !reducedMotion && p > 0.28 && p < 0.72);
    },
    dispose() {
      for (const fx of ripples) {
        boardGroup.remove(fx.mesh);
        fx.mat.dispose();
      }
      ripples.length = 0;
      for (const item of disposables) {
        item.dispose();
      }
      disposables.length = 0;
      scene.clear();
    },
  };
}
