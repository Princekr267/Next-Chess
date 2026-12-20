import type * as ThreeNamespace from "three";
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
  cam: (camera: ThreeNamespace.PerspectiveCamera, progress: number, pullback: number) => void;
  dispose: () => void;
}

const SQUARE_SIZE = 0.62;
const BOARD_SPAN = SQUARE_SIZE * 8;
const BOARD_SURFACE_Y = 0.24;

function lerp(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

function smoothstep(p: number, edge0: number, edge1: number): number {
  const x = Math.min(1, Math.max(0, (p - edge0) / (edge1 - edge0)));
  return x * x * (3 - 2 * x);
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

  // Theme-specific ground plane shader: warm lamp desk / glacial ice / rippling rain puddle
  const surfaceUniforms = {
    uTime: { value: 0 },
    uDeep: { value: new T.Color(colors.surfaceDeep) },
    uEdge: { value: new T.Color(colors.surfaceEdge) },
    uGlint: { value: new T.Color(colors.surfaceGlint) },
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
        varying vec2 vUv;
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
            // Frost: faceted glacial sheet + subtle amber indoor reflection
            float facet = abs(sin(p.x * 6.2 + p.y * 4.4)) * abs(cos(p.x * 3.1 - p.y * 7.0));
            col += uGlint * pow(facet, 5.0) * 0.28;
            alpha *= 0.48;
          } else {
            // Monsoon: dark courtyard puddle with concentric expanding raindrop ripples
            float r1 = sin(length(p - vec2(-0.35, 0.25)) * 22.0 - uTime * 3.2);
            float r2 = sin(length(p - vec2(0.42, -0.22)) * 26.0 - uTime * 2.7 + 1.8);
            float r3 = sin(length(p - vec2(0.08, 0.52)) * 24.0 - uTime * 3.0 + 3.4);
            float rings = max(0.0, (r1 + r2 + r3) / 3.0);
            col += uGlint * pow(rings, 4.0) * 0.34;
            alpha *= 0.55;
          }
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

  world.add(makeMesh(new T.BoxGeometry(6.1, 0.28, 6.1), plinthSideMat, 0, -0.44, 0));
  world.add(makeMesh(new T.BoxGeometry(5.84, 0.22, 5.84), plinthTopMat, 0, -0.19, 0));

  const boardGroup = new T.Group();
  world.add(boardGroup);

  const frameMat = makeStdMat(colors.boardFrame, { roughness: 0.38, metalness: 0.08 });
  boardGroup.add(makeMesh(new T.BoxGeometry(BOARD_SPAN + 0.62, 0.28, BOARD_SPAN + 0.62), frameMat, 0, 0.06, 0));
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
      depth: 0.11,
      bevelEnabled: true,
      bevelSize: 0.032,
      bevelThickness: 0.032,
      bevelSegments: 4,
      curveSegments: 16,
    }),
  );
  knightHeadGeo.translate(-0.02, 0.21, -0.055);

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
  const pCount = isRain ? 90 : isSnow ? 72 : 42;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i += 1) {
    pPos[i * 3] = (((i * 7919) % 100) / 100 - 0.5) * 10.5;
    pPos[i * 3 + 1] = 0.2 + (((i * 104729) % 100) / 100) * 4.8;
    pPos[i * 3 + 2] = (((i * 1299709) % 100) / 100 - 0.5) * 10.5;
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
        size: isRain ? 0.34 : isSnow ? 0.14 : 0.12,
        transparent: true,
        opacity: isRain ? 0.42 : isSnow ? 0.62 : 0.44,
        blending: T.AdditiveBlending,
        depthWrite: false,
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

  const lightStart = new T.Color(colors.lightStart);
  const lightEnd = new T.Color(colors.lightEnd);
  const rimStart = new T.Color(colors.rimStart);
  const rimEnd = new T.Color(colors.rimEnd);
  const hemiStart = new T.Color(colors.hemiSkyStart);
  const hemiEnd = new T.Color(colors.hemiSkyEnd);

  return {
    scene,
    cam(camera, progress, pullback) {
      const u = smoothstep(progress, 0.16, 0.42);
      const v = smoothstep(progress, 0.58, 0.84);
      const pos = mixTriples(preset.cameraPositions, u, v);
      const target = mixTriples(preset.cameraTargets, u, v);
      camera.position.set(
        target[0] + (pos[0] - target[0]) * pullback,
        target[1] + (pos[1] - target[1]) * pullback,
        target[2] + (pos[2] - target[2]) * pullback,
      );
      camera.lookAt(target[0], target[1], target[2]);
    },
    update(elapsedSec, dtSec, pointerX, pointerY, progress, reducedMotion) {
      const p = Math.min(1, Math.max(0, progress));
      world.position.y = reducedMotion ? 0 : Math.sin(elapsedSec * 0.72) * 0.035;
      world.rotation.y =
        -0.14 + (reducedMotion ? 0 : Math.sin(elapsedSec * 0.16) * 0.08 + pointerX * 0.18);
      world.rotation.x = reducedMotion ? 0 : pointerY * 0.04;
      surfaceUniforms.uTime.value = elapsedSec;

      if (!reducedMotion && (isRain || isSnow)) {
        const attr = pGeo.getAttribute("position") as ThreeNamespace.BufferAttribute;
        const speed = isRain ? 4.8 : 0.72;
        const driftX = isRain ? -0.9 : 0.18;
        for (let i = 0; i < pCount; i += 1) {
          let x = attr.getX(i) + driftX * dtSec;
          let y = attr.getY(i) - speed * dtSec;
          if (y < 0.0) y = 5.0;
          if (x < -5.2) x = 5.2;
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
