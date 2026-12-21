import * as THREE from "three";

/**
 * Procedural materials for the hero viewer: no textures are downloaded.
 * Each one is a MeshStandardMaterial with a little GLSL injected, so lights,
 * shadows and fog keep working.
 */

const NOISE = /* glsl */ `
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), u.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * vnoise(p); p *= 2.03; a *= 0.5; } return v; }
`;

function withWorldPos(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vWorld;")
    .replace(
      "#include <worldpos_vertex>",
      "#include <worldpos_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;",
    );
  shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vWorld;\n${NOISE}`);
}

/** Dry farmland around the site: field parcels in a few earth tones with soft borders. */
export function fieldsMaterial(base: string) {
  const m = new THREE.MeshStandardMaterial({ color: base, roughness: 1 });
  m.onBeforeCompile = (shader) => {
    withWorldPos(shader);
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      /* glsl */ `#include <color_fragment>
      vec2 cell = floor(vWorld.xz / vec2(70.0, 46.0));
      vec2 inCell = fract(vWorld.xz / vec2(70.0, 46.0));
      float pick = hash21(cell);
      vec3 tone = pick < 0.33 ? vec3(1.0, 0.97, 0.9) : pick < 0.66 ? vec3(0.95, 0.93, 0.82) : vec3(0.88, 0.92, 0.76);
      float grain = fbm(vWorld.xz * 0.05) * 0.18 + fbm(vWorld.xz * 0.6) * 0.06;
      float edge = smoothstep(0.0, 0.018, min(min(inCell.x, 1.0 - inCell.x), min(inCell.y, 1.0 - inCell.y)));
      diffuseColor.rgb *= tone * (0.88 + grain) * mix(0.8, 1.0, edge);`,
    );
  };
  return m;
}

/** Lawn with mowing stripes and patchy noise. */
export function grassMaterial(base: string) {
  const m = new THREE.MeshStandardMaterial({ color: base, roughness: 0.95 });
  m.onBeforeCompile = (shader) => {
    withWorldPos(shader);
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      /* glsl */ `#include <color_fragment>
      float n = fbm(vWorld.xz * 0.12) * 0.35 + fbm(vWorld.xz * 1.3) * 0.12;
      float stripe = step(0.5, fract(vWorld.x / 6.0)) * 0.05;
      diffuseColor.rgb *= 0.82 + n + stripe;`,
    );
  };
  return m;
}

/** Asphalt with fine aggregate noise. */
export function asphaltMaterial(base: string) {
  const m = new THREE.MeshStandardMaterial({ color: base, roughness: 0.92 });
  m.onBeforeCompile = (shader) => {
    withWorldPos(shader);
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      /* glsl */ `#include <color_fragment>
      diffuseColor.rgb *= 0.9 + fbm(vWorld.xz * 2.5) * 0.2;`,
    );
  };
  return m;
}

/** Sway uniform shared by all foliage. */
export const wind = { value: 0 };

/** Foliage that leans in the wind; works with InstancedMesh (each tree gets its own phase). */
export function foliageMaterial(color: string, sway = 0.12) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = wind;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uWind;")
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float phase = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.07;
        #else
          float phase = 0.0;
        #endif
        float bend = max(position.y, 0.0) * ${sway.toFixed(3)};
        transformed.x += sin(uWind * 1.3 + phase) * bend * 0.12;
        transformed.z += cos(uWind * 0.9 + phase * 1.7) * bend * 0.08;`,
      );
  };
  return m;
}

/** Sky dome: horizon haze to zenith, with a warm glow around the sun. */
export function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uGlow: { value: new THREE.Color() },
      uSun: { value: new THREE.Vector3(0, 1, 0) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith, uHorizon, uGlow, uSun;
      varying vec3 vDir;
      void main() {
        float h = max(vDir.y, 0.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.55));
        float sun = max(dot(normalize(vDir), normalize(uSun)), 0.0);
        col += uGlow * (pow(sun, 8.0) * 0.45 + pow(sun, 220.0) * 1.2);
        col = mix(col, uHorizon, smoothstep(0.0, -0.08, vDir.y));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Sky colours for a sun elevation (degrees): blue day, warm golden hour, dusk. */
export function skyColors(elevation: number) {
  const warm = THREE.MathUtils.clamp(1 - (elevation - 4) / 26, 0, 1); // 1 near the horizon
  const dusk = THREE.MathUtils.clamp(-elevation / 8, 0, 1);
  const zenith = new THREE.Color("#5f8fbf").lerp(new THREE.Color("#6b7fa3"), warm * 0.6).lerp(new THREE.Color("#252b40"), dusk);
  const horizon = new THREE.Color("#dfe7ec").lerp(new THREE.Color("#f2cf9e"), warm).lerp(new THREE.Color("#8a6a5a"), dusk);
  const glow = new THREE.Color("#fff3d6").lerp(new THREE.Color("#ffb066"), warm);
  const sun = new THREE.Color("#fff6e8").lerp(new THREE.Color("#ffc58a"), warm);
  return { zenith, horizon, glow, sun, warm };
}
