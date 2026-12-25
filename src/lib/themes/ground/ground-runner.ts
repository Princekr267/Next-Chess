/**
 * Runs one full-width fragment shader as a footer's ground: sizing, a 30 fps
 * loop that can hold a still picture, and clean-up. The pond (Verdant) and the
 * snowfield (Frost) each bring a shader and their own moving values.
 */
const FRAME_MS = 1000 / 30;
/** Water is soft, so extra pixels only cost battery. */
const DEFAULT_MAX_RATIO = 1;
const PHONE_PX = 640;
const PHONE_SCALE = 0.72;

const VERTEX = `
attribute vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`;

export interface GroundLayout {
  /** Px of scenery above the shore line, and px of open ground above the text. */
  shore: number;
  calm: number;
  ground: readonly [number, number, number];
}

export type GroundUniform = number | readonly [number, number, number] | Float32Array;

export interface GroundScene {
  fragment: string;
  /** Device px per css px to draw at most. */
  maxRatio?: number;
  /** Moves the scene on by `dt` seconds. */
  step: (dt: number) => void;
  /** Values for this frame, by uniform name. A Float32Array is a list of vec4. */
  uniforms: () => Record<string, GroundUniform>;
}

export interface GroundRunner {
  /** Runs the scene, or holds the current picture. */
  setRunning: (running: boolean) => void;
  isRunning: () => boolean;
  draw: () => void;
  dispose: () => void;
}

/** "rgb(11, 19, 18)" or "#0b1312" to 0..1 channels. */
export function parseGround(value: string): [number, number, number] {
  const hex = /^#([\da-f]{6})$/i.exec(value.trim());
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  const parts = value.match(/[\d.]+/g)?.slice(0, 3).map(Number) ?? [];
  return parts.length === 3 ? [parts[0] / 255, parts[1] / 255, parts[2] / 255] : [0.043, 0.075, 0.071];
}

/** Reads the layout a theme's footer sets in CSS. */
export function readGroundLayout(footer: Element): GroundLayout {
  const style = getComputedStyle(footer);
  const px = (name: string) => parseFloat(style.getPropertyValue(name)) || 0;
  return {
    shore: px("--ground-shore"),
    calm: px("--ground-h"),
    ground: parseGround(style.getPropertyValue("--ft-ground-bottom")),
  };
}

function compile(gl: WebGLRenderingContext, fragment: string): WebGLProgram | null {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      console.warn("[ground] shader did not compile:", gl.getShaderInfoLog(shader));
    }
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  gl.deleteProgram(program);
  return null;
}

/** Returns null without WebGL, which leaves the theme's plain CSS ground. */
export function createGroundRunner(
  canvas: HTMLCanvasElement,
  readLayout: () => GroundLayout,
  scene: GroundScene,
): GroundRunner | null {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
  if (!gl) return null;
  const program = compile(gl, scene.fragment);
  if (!program) return null;

  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "a");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const locations = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    let location = locations.get(name);
    if (location === undefined) {
      location = gl.getUniformLocation(program, name);
      locations.set(name, location);
    }
    return location;
  };

  let running = false;
  let rafId = 0;
  let last = 0;

  const draw = () => {
    if (gl.isContextLost()) return;
    for (const [name, value] of Object.entries(scene.uniforms())) {
      if (typeof value === "number") gl.uniform1f(at(name), value);
      else if (value instanceof Float32Array) gl.uniform4fv(at(name), value);
      else gl.uniform3f(at(name), value[0], value[1], value[2]);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const fit = () => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(scene.maxRatio ?? DEFAULT_MAX_RATIO, window.devicePixelRatio || 1);
    const layout = readLayout();
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(at("uSize"), width, canvas.height / ratio);
    gl.uniform1f(at("uRatio"), ratio);
    gl.uniform1f(at("uShore"), layout.shore);
    gl.uniform1f(at("uCalm"), layout.calm);
    gl.uniform1f(at("uScale"), width < PHONE_PX ? PHONE_SCALE : 1);
    gl.uniform3f(at("uGround"), ...layout.ground);
    draw();
  };

  const frame = (now: number) => {
    rafId = window.requestAnimationFrame(frame);
    const elapsed = now - last;
    if (elapsed < FRAME_MS - 2) return;
    last = now;
    scene.step(Math.min(0.05, elapsed / 1000));
    draw();
  };

  const observer = typeof ResizeObserver === "function" ? new ResizeObserver(fit) : null;
  observer?.observe(canvas);
  fit();

  return {
    draw,
    isRunning: () => running,
    setRunning: (next) => {
      if (next === running) return;
      running = next;
      window.cancelAnimationFrame(rafId);
      if (!running) return;
      last = performance.now();
      rafId = window.requestAnimationFrame(frame);
    },
    dispose: () => {
      window.cancelAnimationFrame(rafId);
      running = false;
      observer?.disconnect();
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
