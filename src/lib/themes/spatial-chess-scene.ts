import type * as ThreeNamespace from "three";
import { growIceSheet, paintIceSheet } from "./frost/ice-cracks";
import { createSlabGeometry } from "./slab-geometry";
import { algebraicToCoords, mixHexColors } from "./summer-island-config";
import type { SpatialThemePreset } from "./spatial-chess-presets";

export interface SpatialChessSceneHandle {
  scene: ThreeNamespace.Scene;
  update: (
    elapsedSec: number,
    dtSec: number,
    pointerX: number,
    pointerY: number,
    progress: number,
    reducedMotion: boolean,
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
const BOARD_SPAN = SQUARE_SIZE * 8;
const BOARD_SURFACE_Y = 0.24;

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

function boardCoordsToWorld(file: number, rank: number): [number, number] {
  return [(file - 3.5) * SQUARE_SIZE, (3.5 - rank) * SQUARE_SIZE];
}

export function interpolatePresetBg(
  preset: SpatialThemePreset,
  p: number,
): [string, string, string] {
  return [
    mixHexColors(preset.bgStart[0], preset.bgEnd[0], p),
    mixHexColors(preset.bgStart[1], preset.bgEnd[1], p),
    mixHexColors(preset.bgStart[2], preset.bgEnd[2], p),
  ];
}

/**
 * Shared parameterized Three.js factory for Hearth, Frost, and Monsoon full-bleed
 * 3D Staunton chessboard worlds. Same quality bar as Solstice (sculpted Lathe +
 * Extrude knights, procedural wood/stone grain, shadows, scripted opening, full
 * resource disposal) with distinct surface shaders, atmosphere particles, and lighting.
 */
export function createSpatialChessScene(
  T: typeof ThreeNamespace,
  preset: SpatialThemePreset,
): SpatialChessSceneHandle {
  const { colors } = preset;
  const scene = new T.Scene();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <TItem extends { dispose: () => void }>(item: TItem): TItem => {
    disposables.push(item);
    return item;
  };

  // Three-point theme lighting
  const hemi = new T.HemisphereLight(
    colors.hemiSkyStart,
    colors.hemiGround,
    preset.lightIntensities.hemi,
  );
  scene.add(hemi);

  const keyLight = new T.DirectionalLight(colors.lightStart, preset.lightIntensities.key);
  keyLight.position.set(preset.surface === "desk" ? 3.2 : 6.8, preset.surface === "desk" ? 8.8 : 9.2, 4.8);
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

  const rimLight = new T.DirectionalLight(colors.rimStart, preset.lightIntensities.rim);
  rimLight.position.set(-7.2, 4.0, -6.2);
  scene.add(rimLight);

  const makeStdMat = (
    color: number,
    options?: ThreeNamespace.MeshStandardMaterialParameters,
  ): ThreeNamespace.MeshStandardMaterial =>
    track(
      new T.MeshStandardMaterial({
        color,
        roughness: 0.52,
        metalness: 0.06,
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
  ): ThreeNamespace.CanvasTexture => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (ctx) draw(ctx, size);
    const tex = track(new T.CanvasTexture(canvas));
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  };

  const world = new T.Group();
  scene.add(world);

  // A different sheet of ice on every visit.
  const iceTex =
    preset.surface === "ice"
      ? makeCanvasTex(2048, (ctx, w) => paintIceSheet(ctx, w, growIceSheet(Math.floor(Math.random() * 1e6))))
      : null;
  if (iceTex) {
    iceTex.colorSpace = T.NoColorSpace;
    iceTex.anisotropy = 8;
  }

  // Theme-specific ground plane shader: warm lamp desk / clear lake ice / wet courtyard stone
  const surfaceUniforms = {
    uTime: { value: 0 },
    uDeep: { value: new T.Color(colors.surfaceDeep) },
    uEdge: { value: new T.Color(colors.surfaceEdge) },
    uGlint: { value: new T.Color(colors.surfaceGlint) },
    uIce: { value: iceTex },
    uMode: {
      value: preset.surface === "desk" ? 0 : preset.surface === "ice" ? 1 : 2,
    },
  };

  const surfaceMat = track(
    new T.ShaderMaterial({
      uniforms: surfaceUniforms,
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
        uniform vec3 uEdge;
        uniform vec3 uGlint;
        uniform float uMode;
        uniform sampler2D uIce;
        varying vec2 vUv;
        float hash(vec2 q) { return fract(sin(dot(q, vec2(41.3, 289.1))) * 43758.55); }
        float noise(vec2 q) {
          vec2 i = floor(q);
          vec2 f = fract(q);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float d = length(p);
          vec3 col = mix(uEdge, uDeep, smoothstep(0.0, 0.92, d));
          float alpha = 1.0 - smoothstep(0.65, 1.0, d);
          if (uMode < 0.5) {
            // Hearth: warm desk wood rings + overhead amber lamp pool
            float grain = sin(p.y * 28.0 + sin(p.x * 6.0) * 1.4) * 0.5 + 0.5;
            col += uEdge * grain * 0.14;
            float pool = exp(-d * d * 2.1);
            col += uGlint * pool * 0.22;
            alpha *= 0.72;
          } else if (uMode < 1.5) {
            // Frost: clear lake ice. Cracks near the surface, a second set deeper
            // down, cloudy patches, wind-blown snow and one lamp reflection.
            float cloud = noise(p * 2.1 + 3.0) * 0.6 + noise(p * 5.3 + 9.0) * 0.28 + noise(p * 13.0) * 0.12;
            float swept = noise(vec2(p.x * 3.0 + p.y * 1.4, p.y * 9.0 - p.x * 2.0) + 21.0);
            float dust = smoothstep(0.56, 0.86, swept * 0.55 + noise(p * 24.0) * 0.2 + cloud * 0.35);
            float top = texture2D(uIce, vUv).r;
            // Turned and enlarged, so the deep cracks never line up with the top ones.
            vec2 q = mat2(-0.73, -0.68, 0.68, -0.73) * p * 0.62;
            float low = texture2D(uIce, q * 0.5 + 0.5, 3.2).r;
            col = mix(uDeep * 0.82, col, 0.16 + cloud * 0.5);
            col += vec3(0.36, 0.56, 0.66) * low * 0.3;
            col += vec3(0.80, 0.92, 0.98) * top * (0.42 + cloud * 0.32) * (1.0 - dust * 0.5);
            col += vec3(0.74, 0.86, 0.94) * dust * 0.13;
            col += uGlint * exp(-dot(p - vec2(-0.34, -0.5), p - vec2(-0.34, -0.5)) * 9.0) * 0.16;
            alpha *= 0.62;
          } else {
            // Verdant: wet courtyard stone and one broken lantern reflection. The
            // rain itself only lands on the footer, so nothing splashes here.
            float wet = noise(p * 3.6 + 2.0) * 0.7 + noise(p * 9.0 + 5.0) * 0.3;
            col = mix(uDeep, col, 0.4 + wet * 0.5);
            vec2 m = p - vec2(0.62, -0.28);
            float ripple = noise(vec2(p.x * 5.0, p.y * 26.0 + uTime * 0.5));
            col += uGlint * exp(-m.x * m.x * 46.0 - m.y * m.y * 5.0) * (0.12 + ripple * 0.4);
            alpha *= 0.74;
          }
          // Contact shadow, so the board sits on the ground instead of floating.
          float gap = length(max(abs(p) - 0.4, 0.0));
          col *= 1.0 - 0.6 * exp(-gap * 11.0);
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  );

  const groundDisc = makeMesh(new T.CircleGeometry(7.2, 64), surfaceMat, 0, -0.58, 0, false);
  groundDisc.rotation.x = -Math.PI / 2;
  world.add(groundDisc);

  // Tiered pedestal & beveled tournament board frame
  const plinthTopMat = makeStdMat(colors.plinthTop, {
    roughness: preset.surface === "ice" ? 0.28 : 0.68,
    metalness: preset.surface === "ice" ? 0.12 : 0.04,
  });
  const plinthSideMat = makeStdMat(colors.plinthSide, { roughness: 0.78, metalness: 0.04 });
  const brassMat = makeStdMat(colors.brassTrim, { roughness: 0.28, metalness: 0.8 });

  world.add(makeMesh(createSlabGeometry(T, 6.16, 0.24, 0.26, 0.09), plinthSideMat, 0, -0.45, 0));
  world.add(makeMesh(createSlabGeometry(T, 5.9, 0.26, 0.2, 0.1), plinthTopMat, 0, -0.21, 0));

  const boardGroup = new T.Group();
  world.add(boardGroup);

  const frameMat = makeStdMat(colors.boardFrame, { roughness: 0.38, metalness: 0.08 });
  boardGroup.add(makeMesh(createSlabGeometry(T, BOARD_SPAN + 0.62, 0.28, 0.12, 0.045), frameMat, 0, 0.06, 0));
  boardGroup.add(makeMesh(new T.BoxGeometry(BOARD_SPAN + 0.14, 0.06, BOARD_SPAN + 0.14), brassMat, 0, 0.205, 0, false));

  // Procedural 1024px chessboard surface
  const boardTex = makeCanvasTex(1024, (ctx, w) => {
    const pad = 48;
    const inner = w - pad * 2;
    const sq = inner / 8;

    ctx.fillStyle = colors.boardFrameHex;
    ctx.fillRect(0, 0, w, w);

    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const isLight = (r + c) % 2 === 0;
        ctx.fillStyle = isLight ? colors.boardLightHex : colors.boardDarkHex;
        const x = pad + c * sq;
        const y = pad + r * sq;
        ctx.fillRect(x, y, sq, sq);

        ctx.fillStyle = isLight ? "rgba(180, 152, 112, 0.08)" : "rgba(255, 252, 245, 0.05)";
        for (let g = 0; g < 6; g += 1) {
          const gy = y + (((r * 17 + c * 29 + g * 19) % 100) / 100) * sq;
          ctx.fillRect(x, gy, sq, 1.5);
        }
      }
    }

    ctx.fillStyle = colors.boardCoordHex;
    ctx.font = "600 22px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const files = "abcdefgh";
    for (let i = 0; i < 8; i += 1) {
      const fx = pad + (i + 0.5) * sq;
      ctx.fillText(files[i]!, fx, w - pad / 2 + 1);
      ctx.fillText(files[i]!, fx, pad / 2 - 1);
      const ry = pad + (7 - i + 0.5) * sq;
      ctx.fillText(String(i + 1), pad / 2, ry);
      ctx.fillText(String(i + 1), w - pad / 2, ry);
    }
  });
  boardTex.wrapS = boardTex.wrapT = T.ClampToEdgeWrapping;
  boardTex.anisotropy = 4;

  const boardTopMat = makeStdMat(0xffffff, {
    map: boardTex,
    roughness: preset.surface === "puddle" ? 0.22 : preset.surface === "ice" ? 0.24 : 0.36,
    metalness: 0.06,
  });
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

  // Full sculpted Staunton set (identical craftsmanship to Solstice)
  const makeLathe = (pts: readonly [number, number][]): ThreeNamespace.LatheGeometry => {
    const curve = new T.SplineCurve(pts.map(([x, y]) => new T.Vector2(x, y)));
    const sampled = curve.getPoints(36).map((v) => new T.Vector2(Math.max(0, v.x), v.y));
    return track(new T.LatheGeometry(sampled, 40));
  };

  const base: readonly [number, number][] = [
    [0, 0],
    [0.24, 0],
    [0.245, 0.03],
    [0.22, 0.075],
    [0.195, 0.11],
    [0.21, 0.13],
    [0.14, 0.19],
  ];

  const pawnBodyGeo = makeLathe([...base, [0.088, 0.36], [0.135, 0.41], [0.135, 0.44], [0.078, 0.465], [0, 0.465]]);
  const rookBodyGeo = makeLathe([...base, [0.13, 0.38], [0.125, 0.52], [0.175, 0.59], [0.185, 0.65], [0.12, 0.65], [0.12, 0.58], [0, 0.58]]);
  const knightBaseGeo = makeLathe([...base, [0.13, 0.24], [0, 0.24]]);
  const bishopBodyGeo = makeLathe([...base, [0.095, 0.38], [0.082, 0.52], [0.155, 0.56], [0.15, 0.595], [0.085, 0.625], [0, 0.625]]);
  const queenBodyGeo = makeLathe([...base, [0.112, 0.39], [0.09, 0.6], [0.165, 0.65], [0.158, 0.69], [0.092, 0.72], [0.165, 0.85], [0.125, 0.87], [0.06, 0.88], [0, 0.88]]);
  const kingBodyGeo = makeLathe([...base, [0.118, 0.42], [0.094, 0.66], [0.172, 0.71], [0.168, 0.755], [0.1, 0.785], [0.162, 0.91], [0.12, 0.98], [0.04, 1.0], [0, 1.0]]);

  const horseShape = new T.Shape();
  horseShape.moveTo(-0.11, 0);
  horseShape.quadraticCurveTo(-0.14, 0.16, -0.09, 0.3);
  horseShape.quadraticCurveTo(-0.04, 0.4, 0.02, 0.46);
  horseShape.lineTo(0.05, 0.53);
  horseShape.lineTo(0.095, 0.45);
  horseShape.quadraticCurveTo(0.16, 0.41, 0.21, 0.31);
  horseShape.quadraticCurveTo(0.24, 0.25, 0.19, 0.22);
  horseShape.quadraticCurveTo(0.13, 0.22, 0.08, 0.25);
  horseShape.quadraticCurveTo(0.06, 0.18, 0.11, 0.09);
  horseShape.lineTo(0.12, 0);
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

  const lightMat = makeStdMat(colors.pieceLight, {
    roughness: preset.surface === "ice" ? 0.2 : 0.34,
    metalness: preset.surface === "ice" ? 0.14 : 0.04,
  });
  const darkMat = makeStdMat(colors.pieceDark, {
    roughness: preset.surface === "puddle" ? 0.24 : 0.36,
    metalness: 0.1,
  });
  const feltLightMat = makeStdMat(colors.feltLight, { roughness: 0.92, metalness: 0 });
  const feltDarkMat = makeStdMat(colors.feltDark, { roughness: 0.92, metalness: 0 });

  type PieceType = "p" | "r" | "n" | "b" | "q" | "k";
  const buildPiece = (type: PieceType, isBlack: boolean): ThreeNamespace.Group => {
    const group = new T.Group();
    const mat = isBlack ? darkMat : lightMat;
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

    const felt = new T.Mesh(sharedGeos.feltDisc, isBlack ? feltDarkMat : feltLightMat);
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
        add(sharedGeos.rookMerlon, Math.cos(ang) * 0.148, 0.705, Math.sin(ang) * 0.148, undefined, [0, -ang + Math.PI / 2, 0]);
      }
    } else if (type === "n") {
      add(knightBaseGeo);
      const head = new T.Mesh(knightHeadGeo, mat);
      head.castShadow = true;
      head.receiveShadow = true;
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

  const backRank: readonly PieceType[] = ["r", "n", "b", "q", "k", "b", "n", "r"];
  const files = "abcdefgh";
  const pieceMap = new Map<string, ThreeNamespace.Group>();

  const place = (sq: string, type: PieceType, isBlack: boolean) => {
    const [f, r] = algebraicToCoords(sq);
    const [x, z] = boardCoordsToWorld(f, r);
    const piece = buildPiece(type, isBlack);
    piece.position.set(x, BOARD_SURFACE_Y, z);
    boardGroup.add(piece);
    pieceMap.set(sq, piece);
  };

  for (let i = 0; i < 8; i += 1) {
    place(`${files[i]}1`, backRank[i]!, false);
    place(`${files[i]}2`, "p", false);
    place(`${files[i]}7`, "p", true);
    place(`${files[i]}8`, backRank[i]!, true);
  }

  // Theme atmosphere particles: dust motes / falling snow / diagonal rain streaks
  const isRain = preset.weather === "rain";
  const isSnow = preset.weather === "snow";
  // Falling weather fills the whole view; dust hangs in the lamp's light. The
  // page's own canvas adds the far drops and flakes behind the board.
  const falling = isRain || isSnow;
  const spreadX = falling ? 24 : 10.5;
  const spreadZ = falling ? 13 : 10.5;
  const topY = falling ? 8.5 : 5;
  // Low enough that drops and flakes leave through the bottom of the screen.
  const floorY = falling ? -8 : 0.2;
  const pCount = isRain ? 170 : isSnow ? 180 : 42;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i += 1) {
    pPos[i * 3] = (((i * 7919) % 101) / 101 - 0.5) * spreadX;
    pPos[i * 3 + 1] = floorY + (((i * 104729) % 1009) / 1009) * (topY - floorY);
    pPos[i * 3 + 2] = (((i * 1299709) % 107) / 107 - (falling ? 0.62 : 0.5)) * spreadZ;
  }
  const pGeo = track(new T.BufferGeometry());
  pGeo.setAttribute("position", new T.BufferAttribute(pPos, 3));
  const pTex = makeCanvasTex(64, (ctx, w) => {
    if (isRain) {
      ctx.strokeStyle = "rgba(235, 246, 240, 0.85)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(w * 0.58, 4);
      ctx.lineTo(w * 0.42, w - 4);
      ctx.stroke();
    } else {
      const grad = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      grad.addColorStop(0, "rgba(255, 250, 238, 0.92)");
      grad.addColorStop(1, "rgba(255, 250, 238, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, w);
    }
  });
  const particles = new T.Points(
    pGeo,
    track(
      new T.PointsMaterial({
        map: pTex,
        size: isRain ? 0.34 : isSnow ? 0.055 : 0.12,
        transparent: true,
        opacity: isRain ? 0.42 : isSnow ? 0.62 : 0.44,
        blending: T.AdditiveBlending,
        depthWrite: false,
        // Falling weather crosses in front of the floor instead of ending on it.
        depthTest: !falling,
        color: colors.particleTint,
      }),
    ),
  );
  scene.add(particles);

  // Scripted opening hops + landing ripple ring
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

  const stepOpening = (dt: number, shouldPlay: boolean) => {
    if (shouldPlay && !activeTween) {
      waitSec += dt;
      if (waitSec > 0.72) {
        waitSec = 0;
        const n = preset.moves.length;
        const k = moveIdx % (2 * n);
        moveIdx += 1;
        const forward = k < n;
        const mv = preset.moves[forward ? k : 2 * n - 1 - k]!;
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
          color: colors.rippleColor,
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
      const fx = ripples[i]!;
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

  /** 0..1: how far the board has turned to face the reader squarely. */
  let squareUp = 0;
  const lightStart = new T.Color(colors.lightStart);
  const lightEnd = new T.Color(colors.lightEnd);
  const rimStart = new T.Color(colors.rimStart);
  const rimEnd = new T.Color(colors.rimEnd);
  const hemiStart = new T.Color(colors.hemiSkyStart);
  const hemiEnd = new T.Color(colors.hemiSkyEnd);

  return {
    scene,
    cam(camera, progress, pullback, exit = 0) {
      const u = glide(progress, 0.08, 0.46);
      const v = glide(progress, 0.54, 0.92);
      const pos = mixTriples(preset.cameraPositions, u, v);
      const target = mixTriples(preset.cameraTargets, u, v);
      camera.position.set(
        target[0] + (pos[0] - target[0]) * pullback,
        target[1] + (pos[1] - target[1]) * pullback,
        target[2] + (pos[2] - target[2]) * pullback,
      );
      const lift = glide(exit, 0, 0.62);
      squareUp = lift;
      if (lift === 0) {
        camera.lookAt(target[0], target[1], target[2]);
        return;
      }
      // On wide screens the playable board waits on the right, so drift that way.
      const aside = camera.aspect > 1.1 ? -2.9 : 0;
      camera.position.set(
        lerp(camera.position.x, aside, lift),
        lerp(camera.position.y, 11.5 * pullback, lift),
        lerp(camera.position.z, 1.1, lift),
      );
      camera.lookAt(lerp(target[0], aside, lift), lerp(target[1], 0, lift), lerp(target[2], 0, lift));
    },
    update(elapsedSec, dtSec, pointerX, pointerY, progress, reducedMotion) {
      const p = Math.min(1, Math.max(0, progress));
      world.position.y = reducedMotion ? 0 : Math.sin(elapsedSec * 0.72) * 0.035;
      const sway = reducedMotion ? 0 : Math.sin(elapsedSec * 0.16) * 0.08 + pointerX * 0.18;
      world.rotation.y = (sway - 0.14) * (1 - squareUp);
      world.rotation.x = reducedMotion ? 0 : pointerY * 0.04 * (1 - squareUp);
      surfaceUniforms.uTime.value = elapsedSec;

      if (!reducedMotion && (isRain || isSnow)) {
        const attr = pGeo.getAttribute("position") as ThreeNamespace.BufferAttribute;
        const speed = isRain ? 4.8 : 0.72;
        const driftX = isRain ? -0.9 : 0.18;
        for (let i = 0; i < pCount; i += 1) {
          let x = attr.getX(i) + driftX * dtSec;
          let y = attr.getY(i) - speed * dtSec;
          if (y < floorY) y = topY;
          if (x < -spreadX / 2) x = spreadX / 2;
          else if (x > spreadX / 2) x = -spreadX / 2;
          attr.setX(i, x);
          attr.setY(i, y);
        }
        attr.needsUpdate = true;
      } else if (!reducedMotion) {
        particles.rotation.y = elapsedSec * 0.025;
      }

      keyLight.position.set(
        lerp(preset.surface === "desk" ? 3.2 : 6.8, 8.8, p),
        lerp(preset.surface === "desk" ? 8.8 : 9.2, 3.6, p),
        lerp(4.8, 3.0, p),
      );
      keyLight.color.copy(lightStart).lerp(lightEnd, p);
      rimLight.color.copy(rimStart).lerp(rimEnd, p);
      hemi.color.copy(hemiStart).lerp(hemiEnd, p);

      stepOpening(dtSec, !reducedMotion && p > 0.28 && p < 0.72);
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
