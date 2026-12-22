import type * as ThreeNamespace from "three";
import type { SunCyclePalette } from "./sun-cycle";

export interface SolsticeBeachSceneHandle {
  scene: ThreeNamespace.Scene;
  update: (
    elapsedSec: number,
    sun: SunCyclePalette,
    options: {
      reducedMotion: boolean;
      calmPlay: boolean;
      scrollParallax: number;
    },
  ) => void;
  dispose: () => void;
}

/**
 * Generates a tileable linen/canvas weave bump texture procedurally in memory
 * (zero raster files, zero external licences).
 */
function createWeaveTexture(
  T: typeof ThreeNamespace,
  size = 128,
): ThreeNamespace.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, size, size);
    const step = 4;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const alt = ((x / step) + (y / step)) % 2 === 0;
        ctx.fillStyle = alt ? "#969696" : "#6c6c6c";
        ctx.fillRect(x, y, step - 1, step - 1);
      }
    }
  }
  const tex = new T.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(6, 4);
  return tex;
}

/**
 * Generates an 8-gore alternating ivory & coastal teal/coral striped parasol texture.
 */
function createParasolStripeTexture(
  T: typeof ThreeNamespace,
  size = 512,
): ThreeNamespace.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const r = size / 2;
    for (let i = 0; i < 8; i += 1) {
      const a0 = (i / 8) * Math.PI * 2;
      const a1 = ((i + 1) / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a0, a1);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? "#fbf6eb" : "#1a7a84";
      ctx.fill();
      // Subtle seam crease between gores
      ctx.strokeStyle = "rgba(18, 42, 48, 0.24)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
      ctx.stroke();
    }
    // Thin coral scalloped border trim near edge
    ctx.strokeStyle = "#e86b58";
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

/**
 * Procedural Solstice beach shore scene:
 * - Custom GLSL shore water: layered travelling waves, depth-based turquoise->deep
 *   color, Fresnel grazing glow, sun reflection & glints tied to sun-cycle,
 *   advancing/retreating foam line with wet-sand darkening, and shallow caustics.
 * - Real-material props: 8-gore domed striped parasol (slight sag between ribs,
 *   scalloped rim, metal ribs, brass crank/hinge pole, finial, weave bump map,
 *   subtle edge flutter) + slatted loungers (tubular frame, angled back, cushion
 *   with fold seams, folded towel, sun-angled contact shadows).
 * - Calm `/play` mode: hides foreground loungers/parasol, slow water only.
 */
export function createSolsticeBeachScene(
  T: typeof ThreeNamespace,
  initialSun: SunCyclePalette,
  options?: { calmPlay?: boolean },
): SolsticeBeachSceneHandle {
  const scene = new T.Scene();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <TItem extends { dispose: () => void }>(item: TItem): TItem => {
    disposables.push(item);
    return item;
  };

  // Lighting driven live by P3 sun-cycle palette
  const hemi = new T.HemisphereLight(initialSun.hemiSky, initialSun.hemiGround, 1.35);
  scene.add(hemi);

  const keyLight = new T.DirectionalLight(initialSun.keyLight, 2.2);
  keyLight.position.set(
    initialSun.keyPosition[0],
    Math.max(2.5, initialSun.keyPosition[1]),
    Math.max(2.5, initialSun.keyPosition[2]),
  );
  scene.add(keyLight);

  const rimLight = new T.DirectionalLight(initialSun.rimLight, 0.85);
  rimLight.position.set(-7, 4, -5);
  scene.add(rimLight);

  // Shared shore water & wet sand GLSL plane (covers horizon sea down to foreground sand)
  const waterUniforms = {
    uTime: { value: 0 },
    uDeep: { value: new T.Color(initialSun.waterDeep) },
    uShallow: { value: new T.Color(initialSun.waterShallow) },
    uGlint: { value: new T.Color(initialSun.waterGlint) },
    uSandDry: { value: new T.Color(initialSun.duneBottom) },
    uSandTop: { value: new T.Color(initialSun.duneTop) },
    uKeyDir: { value: new T.Vector3(0.4, 0.6, -0.7).normalize() },
    uScroll: { value: 0 },
  };

  const shoreMat = track(
    new T.ShaderMaterial({
      uniforms: waterUniforms,
      transparent: true,
      depthWrite: true,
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
        uniform vec3 uSandDry;
        uniform vec3 uSandTop;
        uniform vec3 uKeyDir;
        uniform float uScroll;
        varying vec2 vUv;

        void main() {
          // vUv.y: 0 = bottom foreground sand, 1 = distant sea horizon
          float y = vUv.y;
          float x = vUv.x;

          // Subtle curved shoreline with advancing/retreating tide wash
          float waveA = sin(x * 13.0 + uTime * 0.65) * 0.018;
          float waveB = sin(x * 23.0 - uTime * 0.92 + 1.4) * 0.009;
          float tide = sin(uTime * 0.72) * 0.042;
          float shoreLine = 0.34 + waveA + waveB + tide - uScroll * 0.035;

          // Sand zone (below shoreline) with wet-sand darkening behind receding wave
          float wetEdge = shoreLine + 0.075;
          vec3 drySand = mix(uSandDry, uSandTop, smoothstep(0.0, 0.38, y));
          float grain = fract(sin(dot(floor(vec2(x * 480.0, y * 180.0)), vec2(12.9898, 78.233))) * 43758.5453);
          drySand *= 0.96 + grain * 0.07;
          float wetMask = smoothstep(wetEdge, shoreLine - 0.02, y);
          vec3 sandCol = mix(drySand, drySand * 0.66, wetMask * 0.72);

          // Water zone (above shoreline): depth turquoise -> deep coastal blue
          float depth = clamp((y - shoreLine) / 0.66, 0.0, 1.0);
          vec3 waterCol = mix(uShallow, uDeep, pow(depth, 0.72));

          // Travelling wave crests
          float ripples = sin(y * 85.0 - uTime * 2.1 + x * 10.0) * 0.5 + 0.5;
          float ripples2 = sin(y * 140.0 - uTime * 2.8 - x * 16.0) * 0.5 + 0.5;
          float waveCrest = pow(ripples * 0.65 + ripples2 * 0.35, 3.0);
          waterCol += uGlint * waveCrest * (1.0 - depth * 0.55) * 0.14;

          // Shallow procedural caustics near shore
          vec2 cUv = vec2(x * 16.0, y * 18.0);
          float c1 = sin(cUv.x + sin(cUv.y + uTime * 0.8)) * cos(cUv.y - uTime * 0.55);
          float caustic = pow(max(0.0, c1), 5.0) * (1.0 - smoothstep(0.0, 0.32, depth));
          waterCol += uGlint * caustic * 0.24;

          // Fresnel horizon sheen & sun reflection path
          float fresnel = pow(depth, 2.2) * 0.35;
          float sunX = clamp(0.5 + uKeyDir.x * 0.38, 0.12, 0.88);
          float sunPath = exp(-pow((x - sunX) * 8.5, 2.0)) * smoothstep(0.1, 0.9, y);
          float sparkle = pow(ripples * ripples2, 6.0);
          waterCol = mix(waterCol, uGlint, fresnel * 0.45);
          waterCol += uGlint * (sunPath * 0.22 + sunPath * sparkle * 0.65);

          // Foam line hugging the advancing/retreating edge
          float dist = abs(y - shoreLine);
          float foam = (1.0 - smoothstep(0.0, 0.022 + waveCrest * 0.014, dist)) * (0.72 + waveCrest * 0.28);
          float innerFoam = (1.0 - smoothstep(0.0, 0.016, abs(y - (shoreLine + 0.068)))) * 0.36 * (0.6 + ripples * 0.4);

          float inWater = smoothstep(shoreLine - 0.008, shoreLine + 0.012, y);
          vec3 col = mix(sandCol, waterCol, inWater);
          col = mix(col, mix(vec3(0.97, 0.98, 1.0), uGlint, 0.25), clamp(foam + innerFoam, 0.0, 0.85));

          // Soft top horizon fade into the CSS sky gradient
          float alpha = 1.0 - smoothstep(0.84, 1.0, y);
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }),
  );

  const shoreGeo = track(new T.PlaneGeometry(24, 6.2, 1, 1));
  const shoreMesh = new T.Mesh(shoreGeo, shoreMat);
  shoreMesh.position.set(0, -1.55, 0);
  shoreMesh.rotation.x = -0.34;
  scene.add(shoreMesh);

  // Build realistic 8-gore parasol + slatted loungers group (hidden in calm /play mode)
  const propsGroup = new T.Group();
  propsGroup.visible = !options?.calmPlay;
  scene.add(propsGroup);

  const weaveTex = track(createWeaveTexture(T));
  const stripeTex = track(createParasolStripeTexture(T));
  const canvasMat = track(
    new T.MeshStandardMaterial({
      map: stripeTex,
      bumpMap: weaveTex,
      bumpScale: 0.015,
      roughness: 0.86,
      metalness: 0.02,
      side: T.DoubleSide,
    }),
  );
  const metalMat = track(
    new T.MeshStandardMaterial({
      color: 0xcbd5db,
      roughness: 0.3,
      metalness: 0.82,
    }),
  );
  const brassMat = track(
    new T.MeshStandardMaterial({
      color: 0xc89a46,
      roughness: 0.28,
      metalness: 0.8,
    }),
  );
  const teakMat = track(
    new T.MeshStandardMaterial({
      color: 0x8d5e37,
      roughness: 0.72,
      metalness: 0.04,
    }),
  );
  const cushionMat = track(
    new T.MeshStandardMaterial({
      color: 0xf4eee2,
      bumpMap: weaveTex,
      bumpScale: 0.01,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const towelMat = track(
    new T.MeshStandardMaterial({
      color: 0xd96654,
      bumpMap: weaveTex,
      bumpScale: 0.018,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const shadowMat = track(
    new T.MeshBasicMaterial({
      color: 0x102833,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    }),
  );

  // Reusable scalloped 8-gore canopy geometry (slight sag between ribs)
  const buildParasol = (scale = 1): { group: ThreeNamespace.Group; canopy: ThreeNamespace.Group } => {
    const group = new T.Group();
    group.scale.setScalar(scale);

    // Angled pole + brass hinge collar + crank
    const poleGeo = track(new T.CylinderGeometry(0.026, 0.032, 2.05, 14));
    const pole = new T.Mesh(poleGeo, metalMat);
    pole.position.set(0, 1.0, 0);
    group.add(pole);

    const hingeGeo = track(new T.CylinderGeometry(0.042, 0.042, 0.14, 14));
    const hinge = new T.Mesh(hingeGeo, brassMat);
    hinge.position.set(0, 1.12, 0);
    group.add(hinge);

    const canopy = new T.Group();
    canopy.position.set(0, 2.0, 0);
    canopy.rotation.z = -0.22;
    group.add(canopy);

    // 8-gore domed canopy with slight sag between radial ribs
    const coneGeo = track(new T.ConeGeometry(1.18, 0.42, 32, 4, true));
    const posAttr = coneGeo.attributes.position as ThreeNamespace.BufferAttribute;
    for (let i = 0; i < posAttr.count; i += 1) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      const ang = Math.atan2(vz, vx);
      const r = Math.hypot(vx, vz) / 1.18;
      // Subtle gore sag + scalloped rim
      const goreWave = Math.abs(Math.sin(ang * 4));
      const sag = r * r * 0.055 * goreWave;
      const dome = Math.sin(r * Math.PI * 0.5) * 0.08;
      posAttr.setY(i, vy + dome - sag);
    }
    coneGeo.computeVertexNormals();
    const canopyMesh = new T.Mesh(coneGeo, canvasMat);
    canopyMesh.position.y = -0.1;
    canopy.add(canopyMesh);

    // 8 thin radial metal ribs underneath
    const ribGeo = track(new T.CylinderGeometry(0.008, 0.008, 1.14, 6));
    ribGeo.rotateZ(Math.PI / 2);
    for (let i = 0; i < 8; i += 1) {
      const rib = new T.Mesh(ribGeo, metalMat);
      const a = (i / 8) * Math.PI * 2;
      rib.position.set(Math.cos(a) * 0.54, -0.16, Math.sin(a) * 0.54);
      rib.rotation.y = -a;
      rib.rotation.z = -0.28;
      canopy.add(rib);
    }

    // Center finial
    const finial = new T.Mesh(track(new T.SphereGeometry(0.055, 14, 12)), brassMat);
    finial.position.y = 0.14;
    canopy.add(finial);

    // Contact shadow disc on sand
    const sh = new T.Mesh(track(new T.CircleGeometry(1.15, 28)), shadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(0.18, 0.01, 0.08);
    group.add(sh);

    return { group, canopy };
  };

  const buildLounger = (scale = 1, withTowel = true): ThreeNamespace.Group => {
    const g = new T.Group();
    g.scale.setScalar(scale);

    // Tubular aluminum side rails & legs
    const railGeo = track(new T.CylinderGeometry(0.018, 0.018, 1.55, 10));
    railGeo.rotateZ(Math.PI / 2);
    for (const z of [-0.28, 0.28]) {
      const rail = new T.Mesh(railGeo, metalMat);
      rail.position.set(0, 0.22, z);
      g.add(rail);
    }
    const legGeo = track(new T.CylinderGeometry(0.016, 0.016, 0.22, 8));
    for (const x of [-0.58, 0.58]) {
      for (const z of [-0.28, 0.28]) {
        const leg = new T.Mesh(legGeo, metalMat);
        leg.position.set(x, 0.11, z);
        g.add(leg);
      }
    }

    // Slatted teak deck base
    const slatGeo = track(new T.BoxGeometry(0.12, 0.025, 0.54));
    for (let i = 0; i < 6; i += 1) {
      const slat = new T.Mesh(slatGeo, teakMat);
      slat.position.set(-0.2 + i * 0.15, 0.24, 0);
      g.add(slat);
    }

    // Cream cushion + angled backrest
    const seatCushion = new T.Mesh(track(new T.BoxGeometry(0.95, 0.075, 0.54)), cushionMat);
    seatCushion.position.set(0.18, 0.29, 0);
    g.add(seatCushion);

    const backPivot = new T.Group();
    backPivot.position.set(-0.28, 0.28, 0);
    backPivot.rotation.z = 0.62;
    const backCushion = new T.Mesh(track(new T.BoxGeometry(0.62, 0.07, 0.54)), cushionMat);
    backCushion.position.set(-0.31, 0.02, 0);
    backPivot.add(backCushion);
    g.add(backPivot);

    if (withTowel) {
      const towel = new T.Mesh(track(new T.BoxGeometry(0.32, 0.04, 0.48)), towelMat);
      towel.position.set(0.46, 0.345, 0);
      g.add(towel);
    }

    // Soft grounded contact shadow
    const sh = new T.Mesh(track(new T.PlaneGeometry(1.75, 0.72)), shadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(0.08, 0.008, 0.05);
    g.add(sh);

    return g;
  };

  // Foreground arrangement (left shore): two loungers + one striped parasol
  const fgParasol = buildParasol(1.0);
  fgParasol.group.position.set(-4.35, -2.18, 1.45);
  propsGroup.add(fgParasol.group);

  const fgLoungerA = buildLounger(0.95, true);
  fgLoungerA.position.set(-3.35, -2.16, 1.9);
  fgLoungerA.rotation.y = 0.28;
  propsGroup.add(fgLoungerA);

  const fgLoungerB = buildLounger(0.92, false);
  fgLoungerB.position.set(-4.95, -2.16, 2.08);
  fgLoungerB.rotation.y = 0.42;
  propsGroup.add(fgLoungerB);

  // Distant smaller pair (right shore horizon depth)
  const bgParasol = buildParasol(0.62);
  bgParasol.group.position.set(4.65, -2.06, 0.9);
  propsGroup.add(bgParasol.group);

  const bgLounger = buildLounger(0.58, true);
  bgLounger.position.set(5.3, -2.05, 1.15);
  bgLounger.rotation.y = -0.34;
  propsGroup.add(bgLounger);

  return {
    scene,
    update(elapsedSec, sun, opts) {
      waterUniforms.uTime.value = opts.calmPlay ? elapsedSec * 0.42 : elapsedSec;
      waterUniforms.uDeep.value.set(sun.waterDeep);
      waterUniforms.uShallow.value.set(sun.waterShallow);
      waterUniforms.uGlint.value.set(sun.waterGlint);
      waterUniforms.uSandDry.value.set(sun.duneBottom);
      waterUniforms.uSandTop.value.set(sun.duneTop);
      waterUniforms.uKeyDir.value
        .set(sun.keyPosition[0], Math.max(2.5, sun.keyPosition[1]), sun.keyPosition[2])
        .normalize();
      waterUniforms.uScroll.value = opts.scrollParallax;

      hemi.color.set(sun.hemiSky);
      hemi.groundColor.set(sun.hemiGround);
      keyLight.color.set(sun.keyLight);
      keyLight.position.set(
        sun.keyPosition[0],
        Math.max(2.5, sun.keyPosition[1]),
        Math.max(2.5, sun.keyPosition[2]),
      );
      rimLight.color.set(sun.rimLight);

      propsGroup.visible = !opts.calmPlay;
      if (!opts.calmPlay && !opts.reducedMotion) {
        fgParasol.canopy.rotation.z = -0.22 + Math.sin(elapsedSec * 1.4) * 0.018;
        bgParasol.canopy.rotation.z = -0.22 + Math.sin(elapsedSec * 1.2 + 1.1) * 0.014;
      }
      // Slight parallax drift on shore band with scroll
      shoreMesh.position.y = -1.55 - opts.scrollParallax * 0.14;
    },
    dispose() {
      for (const item of disposables) {
        item.dispose();
      }
      disposables.length = 0;
      scene.clear();
    },
  };
}
