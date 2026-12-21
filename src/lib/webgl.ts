let support: boolean | undefined;

/**
 * Whether this browser can draw WebGL. Checked once per page and the test
 * context released: each check creates a context, and browsers drop the oldest
 * live context (a visible 3D scene) once there are about 16.
 */
export function hasWebGL(): boolean {
  if (support === undefined) {
    try {
      const c = document.createElement("canvas");
      const gl = (c.getContext("webgl2") || c.getContext("webgl")) as WebGLRenderingContext | null;
      support = !!gl;
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      support = false;
    }
  }
  return support;
}
