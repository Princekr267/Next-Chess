export interface FrameGate {
  /** False while the graphics chip is still drawing the last frame. */
  ready: () => boolean;
  /** Call right after drawing a frame. */
  sent: () => void;
}

/**
 * Holds back a new frame until the last one is finished. A chip slower than the
 * screen would otherwise queue frames up, and scrolling the whole page would
 * stall each time that queue fills.
 */
export function createFrameGate(gl: WebGL2RenderingContext): FrameGate {
  let fence: WebGLSync | null = null;
  return {
    ready() {
      if (!fence) return true;
      if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return false;
      gl.deleteSync(fence);
      fence = null;
      return true;
    },
    sent() {
      if (fence) gl.deleteSync(fence);
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    },
  };
}
