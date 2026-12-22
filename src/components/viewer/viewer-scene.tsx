"use client";
/* eslint-disable react-hooks/immutability -- three.js objects (materials, cameras, the renderer) are mutated in place every frame; that is how R3F works. */
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Html, Line, OrbitControls } from "@react-three/drei";
import type { Facility, Place, PlotFacts, Site3D, Unit, UnitStatus } from "@/lib/data/types";
import { Surroundings, type PlaceLabels } from "./scene-surroundings";
import { asphaltMaterial, fieldsMaterial, grassMaterial, skyColors, skyMaterial, wind } from "./scene-materials";
import { Benches, BoundaryWall, CommunityCentre, Gate, SampleVilla, StreetLights, Trees } from "./scene-props";
import { BookedHomes, type Home } from "./scene-homes";
import { FlatText, type V2 } from "./flat-text";
import { Facilities, RoadWidths, placeFacilities } from "./scene-facilities";
import {
  HEIGHTS, at, toHorizon, buildPlots, buildSurfaces, homeSlot, type HomeSlot, paintPlots, plotFrame, plotOutline, plotSolid, zoneCentres, type PlotGeometry, type PlotMeta,
} from "./world-geometry";

export type CameraCommand = { kind: "in" | "out" | "reset" | "plots"; n: number };

export type ViewerSceneProps = {
  /** Called once the first frames have drawn, to lift the loading screen. */
  onReady?: () => void;
  site: Site3D;
  units: Unit[];
  projectName: string;
  /** Intro flight in site metres ([x, h, y], origin bottom-left) and its length. */
  intro: { path: [number, number, number][]; lookAt: [number, number, number][]; durationS: number };
  /** Drone orbit around the site: turns after the intro flight, and seconds per turn. */
  drone: { turns: number; secondsPerTurn: number };
  /** Endless drone orbit, started from the overlay; any drag stops it. */
  droneOn: boolean;
  onDroneEnd: () => void;
  /** Bumps to (re)play the intro; 0 = do not play. */
  introRun: number;
  onIntroEnd: () => void;
  /** Unit vector to the sun (scene axes) and its elevation in degrees. */
  sun: { direction: [number, number, number]; elevation: number };
  hoveredId: string | null;
  selectedId: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string | null) => void;
  /** Plots that pass the filters keep their status colour; the rest are muted. */
  isVisible: (u: Unit) => boolean;
  villaId: string | null;
  command: CameraCommand | null;
  compassRef: React.RefObject<HTMLElement | null>;
  lite: boolean;
  reducedMotion: boolean;
  /** Places around the site (schools, hospitals...), real or demo. */
  places: Place[];
  /** Facilities inside the society (placed on its greens), and the demo badge if they are samples. */
  facilities?: Facility[];
  /** Homes on booked plots, finished or under construction. */
  homes?: Home[];
  facilitiesDemo?: string | null;
  placeLabels: PlaceLabels;
  /** false while the hero is scrolled away: stop rendering. */
  active: boolean;
  labels: {
    /** Everything about a plot, for the card printed over it when selected. */
    plotCard: (u: Unit) => { title: string; status: string; rows: [string, string][]; plate: string[] };
    /** A length as "9.6 m · 31 ft". */
    measure: (m: number) => string;
    road: (widthM: number) => string;
    /** Printed on each road: its width. */
    roadMark: (widthM: number) => string;
    tooltip: (u: Unit) => string; tile: (u: Unit) => [string, string, string | null]; gate: string; community: string; zone: (z: string) => string; demo: string | null; description: string };
};

/** Reads the scene colours from CSS tokens (globals.css), so they live with the design system. */
function useStatusColors() {
  return useMemo(() => {
    const css = getComputedStyle(document.documentElement);
    const c = (v: string, f: string) => new THREE.Color(css.getPropertyValue(v).trim() || f);
    return {
      Available: c("--scene-available", "#4cb782"),
      Hold: c("--scene-hold", "#eeb24a"),
      Sold: c("--scene-booked", "#d9534f"),
      muted: c("--scene-muted", "#d8d0c3"),
      selected: c("--gold", "#e8906f"),
    } satisfies Record<UnitStatus | "muted" | "selected", THREE.Color>;
  }, []);
}

// ---------------------------------------------------------------- environment

function Environment({ sun, radius, lite }: { sun: ViewerSceneProps["sun"]; radius: number; lite: boolean }) {
  const sky = useMemo(() => skyMaterial(), []);
  const light = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const scene = useThree((s) => s.scene);
  // The sun eases toward the slider value instead of jumping, so sky, light and
  // shadows glide when the hour changes (no flash, no sudden dark frame).
  const cur = useRef<{ dir: THREE.Vector3; elev: number } | null>(null);
  const target = useMemo(() => new THREE.Vector3(...sun.direction).normalize(), [sun.direction]);

  // Soft studio reflections for glass and metal, generated in code (no HDR file).
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.35;
    pmrem.dispose();
    return () => {
      scene.environment = null;
      env.dispose();
    };
  }, [gl, scene]);
  useLayoutEffect(() => {
    scene.fog = new THREE.Fog("#dfe7ec", radius * 5.5, radius * 17);
    return () => { scene.fog = null; };
  }, [scene, radius]);
  useLayoutEffect(() => {
    const l = light.current;
    if (!l) return;
    l.target.position.set(0, 0, 0);
    l.target.updateMatrixWorld();
    const cam = l.shadow.camera;
    cam.left = -radius * 1.15; cam.right = radius * 1.15; cam.top = radius * 1.15; cam.bottom = -radius * 1.15;
    cam.near = 10; cam.far = radius * 6;
    cam.updateProjectionMatrix();
  }, [radius]);

  useFrame((_, dt) => {
    const c = (cur.current ??= { dir: target.clone(), elev: sun.elevation });
    const k = 1 - Math.exp(-dt * 6); // ~0.4 s to settle
    c.dir.lerp(target, k).normalize();
    c.elev += (sun.elevation - c.elev) * k;
    const colors = skyColors(c.elev);
    sky.uniforms.uZenith.value.copy(colors.zenith);
    sky.uniforms.uHorizon.value.copy(colors.horizon);
    sky.uniforms.uGlow.value.copy(colors.glow);
    sky.uniforms.uSun.value.copy(c.dir);
    if (scene.fog instanceof THREE.Fog) scene.fog.color.copy(colors.horizon);
    // Twilight floor: below ~4° the sun keeps a low, warm light instead of going out.
    const up = THREE.MathUtils.smoothstep(c.elev, -6, 12);
    const l = light.current;
    if (l) {
      const d = radius * 2.5;
      const y = Math.max(c.dir.y, Math.sin(THREE.MathUtils.degToRad(4)));
      l.position.set(c.dir.x * d, y * d, c.dir.z * d);
      l.color.copy(colors.sun);
      l.intensity = 0.6 + 2.8 * up;
    }
    if (hemi.current) hemi.current.intensity = 0.8 + 0.45 * up;
  });

  return (
    <>
      <mesh material={sky} scale={radius * 14} renderOrder={-1} frustumCulled={false}>
        <sphereGeometry args={[1, 32, 16]} />
      </mesh>
      <hemisphereLight ref={hemi} args={[new THREE.Color("#dfe9f2"), new THREE.Color("#c9b48e"), 1.4]} />
      <ambientLight intensity={0.25} />
      <directionalLight
        ref={light}
        castShadow
        intensity={3}
        shadow-mapSize={lite ? [1024, 1024] : [2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.6}
        shadow-radius={lite ? 2 : 4}
        shadow-blurSamples={lite ? 8 : 16}
      />
    </>
  );
}

// ---------------------------------------------------------------- ground and site

const Ground = memo(function Ground({ radius }: { radius: number }) {
  const mat = useMemo(() => fieldsMaterial("#f6ecd8"), []);
  return (
    <mesh material={mat} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.45, 0]} receiveShadow>
      <circleGeometry args={[radius * 14, 64]} />
    </mesh>
  );
});

const SiteSurfaces = memo(function SiteSurfaces({ site, projectName, lite }: { site: Site3D; projectName: string; lite: boolean }) {
  const g = useMemo(() => buildSurfaces(site), [site]);
  const mats = useMemo(
    () => ({ asphalt: asphaltMaterial("#5d6373"), grass: grassMaterial("#86ad5c") }),
    [],
  );
  useEffect(() => () => [g.roads, g.pads, g.greens, g.markings].forEach((x) => x?.dispose()), [g]);
  return (
    <>
      {g.roads && <mesh geometry={g.roads} material={mats.asphalt} receiveShadow />}
      {g.pads && (
        <mesh geometry={g.pads} castShadow receiveShadow>
          <meshStandardMaterial color="#e3ddd3" roughness={0.9} />
        </mesh>
      )}
      {g.greens && <mesh geometry={g.greens} material={mats.grass} receiveShadow />}
      {g.markings && (
        <mesh geometry={g.markings}>
          <meshStandardMaterial color="#f2c14e" roughness={0.6} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
        </mesh>
      )}
      <BoundaryWall segments={g.wall} />
      {site.gate && <Gate gate={site.gate} name={projectName} />}
      {site.community && <CommunityCentre c={site.community} />}
      <Trees site={site} lite={lite} />
      <StreetLights site={site} lite={lite} />
      {!lite && <Benches site={site} />}
    </>
  );
});

// ---------------------------------------------------------------- plots

function Plots({
  g, colors, isVisible, hoveredId, selectedId, onHover, onSelect, interactive, centre, tooltip, hideLift = false,
}: {
  /** A sample villa stands on the selected plot: don't lift its tile through it. */
  hideLift?: boolean;
  g: PlotGeometry;
  colors: ReturnType<typeof useStatusColors>;
  isVisible: (u: Unit) => boolean;
  hoveredId: string | null;
  selectedId: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string | null) => void;
  interactive: boolean;
  centre: readonly number[];
  tooltip: (u: Unit) => string;
}) {
  useLayoutEffect(() => paintPlots(g, colors, isVisible), [g, colors, isVisible]);
  const pick = (e: ThreeEvent<PointerEvent | MouseEvent>) => (e.faceIndex == null ? null : g.plots[g.triangleToPlot[e.faceIndex]] ?? null);
  const hovered = g.plots.find((p) => p.unit.id === hoveredId) ?? null;
  const selected = g.plots.find((p) => p.unit.id === selectedId) ?? null;

  return (
    <>
      <mesh
        geometry={g.geometry}
        castShadow
        receiveShadow
        onPointerMove={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          const p = pick(e);
          if (p?.unit.id !== hoveredId) onHover(p?.unit.id ?? null);
        }}
        onPointerOut={() => interactive && onHover(null)}
        onClick={(e) => {
          if (!interactive || e.delta > 6) return; // a drag, not a click
          e.stopPropagation();
          onSelect(pick(e)?.unit.id ?? null);
        }}
      >
        <meshStandardMaterial vertexColors roughness={0.7} />
      </mesh>
      <lineSegments geometry={g.edges}>
        <lineBasicMaterial color="#2b2622" transparent opacity={0.28} />
      </lineSegments>
      {hovered && hovered.unit.id !== selectedId && <Lifted plot={hovered} centre={centre} color={colors[hovered.unit.status]} glow />}
      {selected && !hideLift && <Lifted plot={selected} centre={centre} color={colors[selected.unit.status]} glow={false} />}
      {/* One tooltip that stays mounted (drei Html must not mount/unmount on every hover). */}
      <Html
        position={hovered ? hovered.centre.clone().setY(HEIGHTS.plot + 4) : HIDDEN_AT}
        center
        zIndexRange={[40, 30]}
        style={{ pointerEvents: "none", display: hovered && hovered.unit.id !== selectedId ? "block" : "none" }}
      >
        {hovered && (
          <div className="viewer-chip whitespace-nowrap">
            <span className="size-2 rounded-full" style={{ background: `#${colors[hovered.unit.status].getHexString()}` }} aria-hidden />
            {tooltip(hovered.unit)}
          </div>
        )}
      </Html>
    </>
  );
}

/** A plot raised above the others with an outline: hover and selection. */
const HIDDEN_AT = new THREE.Vector3(0, -1000, 0);

function Lifted({ plot, centre, color, glow }: { plot: PlotMeta; centre: readonly number[]; color: THREE.Color; glow: boolean }) {
  const lift = glow ? 1.1 : 0.7;
  const geo = useMemo(() => plotSolid(plot.unit, centre, HEIGHTS.plot + lift), [plot, centre, lift]);
  const outline = useMemo(() => plotOutline(plot.unit, centre, lift + 0.04), [plot, centre, lift]);
  useEffect(() => () => geo?.dispose(), [geo]);
  if (!geo) return null;
  return (
    <group>
      <mesh geometry={geo} castShadow>
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={glow ? 0.28 : 0.2} roughness={0.5} />
      </mesh>
      <Line points={outline} color={glow ? "#2b2622" : "#e07a56"} lineWidth={glow ? 2 : 4} />
    </group>
  );
}

/**
 * Every plot's number, size and (when not available) status printed flat on its
 * tile, in one draw call, so the layout reads at a glance. Fades in as the
 * camera comes down.
 */
function PlotLabels({ plots, tile, lite, slots, raised, homeIds }: { plots: PlotMeta[]; tile: (u: Unit) => [string, string, string | null]; lite: boolean; slots: Map<string, HomeSlot>; raised: Record<string, number>; homeIds: Set<string> }) {
  const COLS = 16;
  const rows = Math.ceil(plots.length / COLS);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const { material, geometry } = useMemo(() => {
    const cw = lite ? 192 : 256, ch = cw / 2;
    const c = document.createElement("canvas");
    c.width = COLS * cw; c.height = rows * ch;
    const ctx = c.getContext("2d")!;
    const family = getComputedStyle(document.body).fontFamily || "sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    plots.forEach((p, i) => {
      const x = (i % COLS) * cw + cw / 2, y = Math.floor(i / COLS) * ch;
      const [a, b, status] = tile(p.unit);
      const draw = (text: string, size: number, weight: number, cy: number, fill = "#1a1410") => {
        ctx.font = `${weight} ${size}px ${family}`;
        let s = size;
        while (ctx.measureText(text).width > cw * 0.94 && s > 10) ctx.font = `${weight} ${--s}px ${family}`;
        ctx.lineWidth = s * 0.22; ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.strokeText(text, x, cy);
        ctx.fillStyle = fill; ctx.fillText(text, x, cy);
      };
      const top = status ? 0.27 : 0.34;
      draw(a, ch * 0.4, 700, y + ch * top);
      draw(b, ch * 0.22, 600, y + ch * (top + 0.33));
      if (status) draw(status, ch * 0.21, 800, y + ch * 0.87, "#5a1712");
    });
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 8;
    tex.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    geo.setAttribute("aCell", new THREE.InstancedBufferAttribute(new Float32Array(plots.map((_, i) => i)), 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { map: { value: tex }, uOpacity: { value: 0 }, uGrid: { value: new THREE.Vector2(COLS, rows) } },
      vertexShader: /* glsl */ `
        attribute float aCell; uniform vec2 uGrid; varying vec2 vUv;
        void main() {
          vec2 cell = vec2(mod(aCell, uGrid.x), floor(aCell / uGrid.x));
          vUv = vec2((cell.x + uv.x) / uGrid.x, 1.0 - (cell.y + 1.0 - uv.y) / uGrid.y);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map; uniform float uOpacity; varying vec2 vUv;
        void main() { vec4 t = texture2D(map, vUv); gl_FragColor = vec4(t.rgb, t.a * uOpacity); if (gl_FragColor.a < 0.02) discard; }`,
    });
    return { material: mat, geometry: geo };
  }, [plots, rows, tile, lite]);
  useEffect(() => () => { material.uniforms.map.value.dispose(); material.dispose(); geometry.dispose(); }, [material, geometry]);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const o = new THREE.Object3D();
    plots.forEach((p, i) => {
      // Hovered and selected tiles are lifted; their labels ride on top.
      o.position.copy(p.centre).setY(HEIGHTS.plot + 0.03 + Math.max(0, raised[p.unit.id] ?? 0));
      o.scale.set(8.4, 1, 4.2);
      // A booked plot has a home on it: print the label in its front yard.
      const slot = homeIds.has(p.unit.id) ? slots.get(p.unit.id) : undefined;
      if (slot) {
        o.position.x = slot.yard[0];
        o.position.z = -slot.yard[1];
        const fit = Math.min(1, (slot.yardLen - 0.6) / (Math.abs(Math.sin(slot.rotY)) > 0.7 ? 8.4 : 4.2));
        o.scale.multiplyScalar(Math.max(0.55, fit)).setY(1);
      }
      // The selected plot prints its own full plate instead.
      if (raised[p.unit.id] === -1) o.scale.setScalar(0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [plots, slots, raised, homeIds]);
  useFrame(({ camera }) => {
    const h = camera.position.y;
    material.uniforms.uOpacity.value = THREE.MathUtils.clamp((330 - h) / 110, 0, 1);
    if (mesh.current) mesh.current.visible = material.uniforms.uOpacity.value > 0.01;
  });
  return <instancedMesh ref={mesh} args={[geometry, material, plots.length]} renderOrder={2} />;
}

// ---------------------------------------------------------------- selected plot: dimensions and facts on the plot


/** The plot's oriented rectangle, its road-side (front) edge and one side edge, in site metres. */
/**
 * The plate printed on a selected plot: number and status, then every fact,
 * two to a line so the text stays large on a narrow plot.
 */
function plateLines(card: ReturnType<ViewerSceneProps["labels"]["plotCard"]>) {
  return [
    { text: card.title, size: 150, weight: 700 },
    { text: card.status, size: 96, weight: 700, color: "#a8462b" },
    ...card.plate.map((t) => ({ text: t, size: 96, weight: 600 })),
  ];
}

/**
 * The selected plot tells its whole story on the ground: its facts printed on
 * the tile, a dimension line with arrows beside its front and side edges, and
 * an arrow to the road it faces with the road's width.
 */
function PlotInfo({ plot, facts, centre, labels }: { plot: PlotMeta | null; facts: PlotFacts | undefined; centre: readonly number[]; labels: ViewerSceneProps["labels"] }) {
  const frame = useMemo(() => (plot ? plotFrame(plot.unit, centre, facts?.widthM) : null), [plot, centre, facts]);
  // Text reads upright for the camera as it was when the plot was picked.
  const camera = useThree((st) => st.camera);
  const view = useMemo<V2>(() => {
    const d = camera.getWorldDirection(new THREE.Vector3());
    return [d.x, -d.z];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, plot]);
  if (!plot || !frame) return null;
  /** Of the two perpendiculars to a direction, the one pointing away from the viewer. */
  const upright = (d: V2): V2 => {
    const u: V2 = [-d[1], d[0]];
    return u[0] * view[0] + u[1] * view[1] >= 0 ? u : [-u[0], -u[1]];
  };
  const y = HEIGHTS.plot + 0.08;
  const ink = "#2b2622";
  const off = (p: V2, n: V2, k: number): V2 => [p[0] + n[0] * k, p[1] + n[1] * k];
  const mid = (a: V2, b: V2): V2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const P = (p: V2, h = y) => new THREE.Vector3(p[0], h, -p[1]);
  const neg = (v: V2): V2 => [-v[0], -v[1]];

  // Everything is drawn inside the plot, on top of its lifted tile.
  const top = HEIGHTS.plot + 0.78;
  /** A thin dimension line just inside edge e (outward normal e.n), arrow tips at the plot's corners. */
  const dimension = (e: { a: V2; b: V2; n: V2; len: number }, m: number, key: string) => {
    const k = -0.45;
    const d: V2 = [(e.b[0] - e.a[0]) / e.len, (e.b[1] - e.a[1]) / e.len];
    const a = off(off(e.a, e.n, k), d, 0.12), b = off(off(e.b, e.n, k), d, -0.12);
    const head = (tip: V2, dir: V2) => {
      const back = off(tip, dir, -0.6);
      return [P(off(back, e.n, 0.25), top), P(tip, top), P(off(back, e.n, -0.25), top)];
    };
    return (
      <group key={key}>
        <Line points={[P(a, top), P(b, top)]} color={ink} lineWidth={1} />
        <Line points={head(a, neg(d))} color={ink} lineWidth={1} />
        <Line points={head(b, d)} color={ink} lineWidth={1} />
        <FlatText lines={[{ text: labels.measure(m), size: 120, weight: 700 }]} at={off(mid(a, b), e.n, -1.1)} up={upright(d)} width={Math.min(7, e.len * 0.62)} y={top + 0.02} />
      </group>
    );
  };

  const card = labels.plotCard(plot.unit);
  const f = frame.front;
  const side = frame.side;
  const towardRoad = f.n;
  // Width along the back edge, depth along a side edge, road arrow at the front.
  const backEdge = { a: off(f.a, f.n, -side.len), b: off(f.b, f.n, -side.len), n: neg(f.n), len: f.len };
  const frontMid = mid(f.a, f.b);
  const arrowTail = off(frontMid, towardRoad, -3.4), arrowTip = off(frontMid, towardRoad, -0.5);
  // The plate runs along the plot's long side, clear of the lines and arrow.
  const long = side.len >= f.len ? side : f;
  const short = long === f ? side : f;
  const longDir: V2 = [(long.b[0] - long.a[0]) / long.len, (long.b[1] - long.a[1]) / long.len];
  const plateAt = off(off(frame.mid, towardRoad, long === side ? -0.6 : 0), side.n, -0.7);
  return (
    <group>
      <FlatText
        at={plateAt}
        up={upright(longDir)}
        width={long.len - (long === side ? 5 : 3.5)}
        maxHeight={short.len - (long === side ? 3.4 : 5)}
        y={top + 0.02}
        lines={plateLines(card)}
      />
      {dimension(backEdge, facts?.widthM ?? f.len, "w")}
      {dimension(side, facts?.depthM ?? side.len, "d")}
      <Line points={[P(arrowTail, top), P(off(arrowTip, towardRoad, -0.9), top)]} color={ink} lineWidth={2.4} />
      <mesh geometry={arrowHeadGeometry()} position={P(arrowTip, top + 0.01)} rotation={[0, Math.atan2(towardRoad[0], towardRoad[1]) - Math.PI, 0]}>
        <meshBasicMaterial color={ink} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

let arrowHead: THREE.BufferGeometry | null = null;
/** A flat triangle (tip at the origin, pointing along local -z), shared by every arrow. */
function arrowHeadGeometry() {
  arrowHead ??= new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.6, 0, 1.1), new THREE.Vector3(0.6, 0, 1.1)]);
  return arrowHead;
}

// ---------------------------------------------------------------- labels

/**
 * Keeps 3D labels off the page's own UI and off each other. Every few frames:
 * a label over an element marked data-label-avoid (headline, bars, panels) is
 * hidden; where labels collide, the higher data-scene-label priority wins.
 */
function LabelAvoider() {
  const gl = useThree((s) => s.gl);
  const tick = useRef(0);
  useFrame(() => {
    if (tick.current++ % 6) return;
    const root = gl.domElement.closest("[data-viewer-root]");
    if (!root) return;
    const blockers = [...root.querySelectorAll<HTMLElement>("[data-label-avoid]")]
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0);
    const labels = [...root.querySelectorAll<HTMLElement>("[data-scene-label]")]
      .filter((e) => e.parentElement?.style.opacity !== "0")
      .map((e) => ({ e, r: e.firstElementChild!.getBoundingClientRect(), p: Number(e.dataset.sceneLabel) }))
      .sort((a, b) => b.p - a.p);
    const pad = 6;
    const hit = (a: DOMRect, b: DOMRect) => a.left < b.right + pad && a.right + pad > b.left && a.top < b.bottom + pad && a.bottom + pad > b.top;
    const kept: DOMRect[] = [];
    for (const l of labels) {
      const hide = blockers.some((b) => hit(l.r, b)) || kept.some((k) => hit(l.r, k));
      l.e.style.visibility = hide ? "hidden" : "";
      if (!hide) kept.push(l.r);
    }
  });
  return null;
}

function MapLabels({ site, plots, labels, show }: { site: Site3D; plots: PlotMeta[]; labels: ViewerSceneProps["labels"]; show: boolean }) {
  const zones = useMemo(() => zoneCentres(plots), [plots]);
  const [far, setFar] = useState(true);
  useFrame(({ camera }) => {
    const f = camera.position.y > 150;
    if (f !== far) setFar(f);
  });
  // Chips stay mounted and are hidden with CSS (see the tooltip note above).
  const chip = (key: string, pos: THREE.Vector3, n: string | null, text: string, sub?: string, visible = show, priority = 2) => (
    <Html key={key} position={pos} center zIndexRange={[20, 0]} style={{ pointerEvents: "none", opacity: visible ? 1 : 0, transition: "opacity 200ms" }}>
      <div className="viewer-chip-wrap" data-scene-label={priority}>
        <div className="viewer-chip whitespace-nowrap">
          {n && <span className="viewer-chip-badge">{n}</span>}
          {text}
          {sub && <span className="text-[0.7rem] font-normal opacity-70">{sub}</span>}
        </div>
        <span className="viewer-chip-stem" aria-hidden />
      </div>
    </Html>
  );
  return (
    <>
      {site.gate && chip("gate", new THREE.Vector3(site.gate.at[0], 14, -site.gate.at[1]), "★", labels.gate, undefined, show, 3)}
      {site.community && chip("cc", new THREE.Vector3(site.community.building.centre[0], 16, -site.community.building.centre[1]), "★", labels.community, undefined, show, 3)}
      {zones.map((z, i) => chip(z.zone, z.centre.clone().setY(10), String(i + 1), labels.zone(z.zone), `${z.available}/${z.plots}`, show && far))}
    </>
  );
}

// ---------------------------------------------------------------- camera

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function CameraRig({
  site, intro, drone, droneOn, onDroneEnd, introRun, onIntroEnd, focus, showcase, command, compassRef, radius, reducedMotion, lite,
}: {
  site: Site3D;
  intro: ViewerSceneProps["intro"];
  drone: ViewerSceneProps["drone"];
  droneOn: boolean;
  onDroneEnd: () => void;
  introRun: number;
  onIntroEnd: () => void;
  focus: THREE.Vector3 | null;
  /** A sample villa to show off: fly to a low three-quarter view of its front. */
  showcase: { at: THREE.Vector3; front: THREE.Vector3 } | null;
  command: CameraCommand | null;
  compassRef: React.RefObject<HTMLElement | null>;
  radius: number;
  reducedMotion: boolean;
  lite: boolean;
}) {
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const { camera, gl } = useThree();
  const toScene = (p: readonly number[]) => new THREE.Vector3(p[0] - site.centre[0], p[1], -(p[2] - site.centre[1]));
  const curves = useMemo(() => {
    const pos = intro.path.map(toScene), look = intro.lookAt.map(toScene);
    return { pos: new THREE.CatmullRomCurve3(pos, false, "centripetal"), look: new THREE.CatmullRomCurve3(look, false, "centripetal"), home: { pos: pos.at(-1)!, look: look.at(-1)! } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intro, site]);
  type Anim =
    | { kind: "intro" | "fly"; t0: number | null; dur: number; fromPos?: THREE.Vector3; toPos?: THREE.Vector3; fromLook?: THREE.Vector3; toLook?: THREE.Vector3 }
    | { kind: "orbit"; t0: number | null; turns: number; theta0: number; r: number; h: number; look0: THREE.Vector3; theta: number; afterIntro: boolean };
  const anim = useRef<Anim | null>(null);

  /** Circle the site like a drone: from where the camera is, around the site centre, back to the same spot. */
  const startOrbit = (turns: number, afterIntro: boolean) => {
    const c = controls.current;
    if (!c) return;
    const p = camera.position;
    anim.current = { kind: "orbit", t0: null, turns, theta0: Math.atan2(p.x, p.z), theta: Math.atan2(p.x, p.z), r: Math.max(Math.hypot(p.x, p.z), radius * 1.5), h: Math.max(p.y, radius * 0.75), look0: c.target.clone(), afterIntro };
  };
  const finishIntro = () => {
    onIntroEnd();
    flyToFocus(); // a plot picked during the flight (or from a shared link)
  };

  const flyTo = (toPos: THREE.Vector3, toLook: THREE.Vector3, dur = 1.1) => {
    const c = controls.current;
    if (!c) return;
    if (reducedMotion) {
      camera.position.copy(toPos); c.target.copy(toLook); c.update();
      return;
    }
    anim.current = { kind: "fly", t0: null, dur, fromPos: camera.position.clone(), toPos, fromLook: c.target.clone(), toLook };
  };

  // Intro (or jump straight to the overview when motion is reduced).
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    if (introRun === 0 || reducedMotion) {
      anim.current = null; // skipping also ends the drone lap that follows the flight
      camera.position.copy(curves.home.pos); c.target.copy(curves.home.look); c.update();
      if (introRun !== 0) onIntroEnd();
      return;
    }
    anim.current = { kind: "intro", t0: null, dur: intro.durationS };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [introRun]);

  // Fly to the selected plot, from the side the camera is already on.
  const focusRef = useRef(focus);
  const flyToFocus = () => {
    const f = focusRef.current;
    if (!f || !controls.current) return;
    const dir = camera.position.clone().sub(controls.current.target).setY(0);
    if (dir.lengthSq() < 1) dir.set(0, 0, 1);
    dir.normalize().multiplyScalar(58);
    flyTo(f.clone().add(dir).setY(52), f.clone());
  };
  /** The visitor takes over: stop the intro flight or drone lap right away. */
  const stopTour = () => {
    const a = anim.current;
    if (!a || (a.kind !== "intro" && a.kind !== "orbit")) return;
    anim.current = null;
    controls.current?.update();
    if (a.kind === "orbit" && !a.afterIntro) onDroneEnd();
    else onIntroEnd();
  };
  useEffect(() => {
    focusRef.current = focus;
    // Picking a plot never waits for the tour: stop it and fly to the plot.
    if (focus) stopTour();
    flyToFocus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  useEffect(() => {
    if (!showcase) return flyToFocus();
    const side = new THREE.Vector3(-showcase.front.z, 0, showcase.front.x);
    const pos = showcase.at.clone().addScaledVector(showcase.front, 32).addScaledVector(side, 17).setY(19);
    flyTo(pos, showcase.at.clone().setY(4), 1.3);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showcase]);

  useEffect(() => {
    const c = controls.current;
    if (!command || !c) return;
    stopTour();
    if (command.kind === "reset") return flyTo(curves.home.pos.clone(), curves.home.look.clone());
    if (command.kind === "plots") {
      // Down over the plots, from the side the camera is on, close enough to read the tiles.
      anim.current = null;
      const dir = camera.position.clone().setY(0);
      if (dir.lengthSq() < 1) dir.set(0, 0, 1);
      return flyTo(dir.setLength(radius * 0.55).setY(radius * 0.5), new THREE.Vector3(0, 0, 0), 1.4);
    }
    const off = camera.position.clone().sub(c.target).multiplyScalar(command.kind === "in" ? 0.65 : 1.5);
    const len = THREE.MathUtils.clamp(off.length(), c.minDistance, c.maxDistance);
    flyTo(c.target.clone().add(off.setLength(len)), c.target.clone(), 0.5);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [command]);

  // Drone 360° from the overlay.
  useEffect(() => {
    if (droneOn) startOrbit(Infinity, false);
    else if (anim.current?.kind === "orbit" && !anim.current.afterIntro) {
      anim.current = null;
      controls.current?.update();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [droneOn]);

  // Touch works like a map app: one finger drags the map to other plots,
  // two fingers pinch to zoom and twist/drag to turn the view (full 360°).
  // The page still scrolls from the header, inventory bar and headline.
  useEffect(() => {
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    if (coarse) gl.domElement.style.touchAction = "none";
  }, [gl]);

  useFrame(({ clock }, dt) => {
    wind.value += dt;
    const c = controls.current;
    const a = anim.current;
    if (c && a) {
      a.t0 ??= clock.elapsedTime;
      const now = clock.elapsedTime;
      // A drone never hangs perfectly still: a slow hover bob plus a little drift.
      const bob = Math.sin(now * 0.9) * 1.2 + Math.sin(now * 2.1) * 0.35;
      if (a.kind === "orbit") {
        const el = now - a.t0;
        const speed = (Math.PI * 2) / drone.secondsPerTurn;
        const total = a.turns * Math.PI * 2;
        // Ramp the speed up over 2.5 s, and down again before a finite orbit ends.
        const rampIn = Math.min(1, el / 2.5);
        const left = total - (a.theta - a.theta0);
        const rampOut = Number.isFinite(total) ? THREE.MathUtils.clamp(left / (speed * 2.5) + 0.08, 0, 1) : 1;
        const w = speed * rampIn * Math.min(1, rampOut);
        a.theta = Math.min(a.theta + w * dt, a.theta0 + total);
        const done = Number.isFinite(total) && a.theta >= a.theta0 + total - 1e-4;
        // Look at the site centre while circling, then settle back on the start view.
        const k = Number.isFinite(total) ? Math.min(rampIn, THREE.MathUtils.clamp(left / (Math.PI * 0.5), 0, 1)) : rampIn;
        c.target.lerpVectors(a.look0, new THREE.Vector3(0, 0, 0), ease(k));
        camera.position.set(Math.sin(a.theta) * a.r, a.h + bob * k, Math.cos(a.theta) * a.r);
        camera.lookAt(c.target);
        camera.rotateZ(-0.05 * (w / speed)); // bank into the turn
        if (done) {
          anim.current = null;
          c.update();
          if (a.afterIntro) finishIntro();
        }
      } else if (a.kind === "intro") {
        const t = Math.min(1, (now - a.t0) / a.dur);
        const e = ease(t);
        camera.position.copy(curves.pos.getPointAt(e));
        c.target.copy(curves.look.getPointAt(e));
        // Bank with the turn of the path, like a drone pilot leaning into a curve.
        const t0 = curves.pos.getTangentAt(Math.max(0, e - 0.02)), t1 = curves.pos.getTangentAt(Math.min(1, e + 0.02));
        const turn = t0.x * t1.z - t0.z * t1.x;
        camera.position.y += bob * Math.sin(Math.PI * t);
        camera.lookAt(c.target);
        camera.rotateZ(THREE.MathUtils.clamp(turn * 1.6, -0.12, 0.12) * Math.sin(Math.PI * t));
        if (t >= 1) {
          anim.current = null;
          c.update();
          if (drone.turns > 0 && !reducedMotion) startOrbit(drone.turns, true);
          else finishIntro();
        }
      } else {
        const t = Math.min(1, (now - a.t0) / a.dur);
        const e = ease(t);
        camera.position.lerpVectors(a.fromPos!, a.toPos!, e);
        c.target.lerpVectors(a.fromLook!, a.toLook!, e);
        c.update();
        if (t >= 1) {
          anim.current = null;
          c.update();
        }
      }
    }
    if (c) {
      // Keep the target over the site and its neighbourhood (so a scroll can
      // zoom in to the school or temple next door, but never lose the site).
      const tgt = c.target;
      const r = Math.hypot(tgt.x, tgt.z);
      if (r > radius * 3.2) tgt.multiplyScalar((radius * 3.2) / r);
      tgt.y = 0;
      const az = Math.atan2(camera.position.x - tgt.x, camera.position.z - tgt.z);
      if (compassRef.current) compassRef.current.style.transform = `rotate(${az}rad)`;
    }
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enabled
      enableDamping
      dampingFactor={0.08}
      minDistance={25}
      maxDistance={radius * 5.5}
      zoomToCursor
      maxPolarAngle={THREE.MathUtils.degToRad(78)}
      minPolarAngle={THREE.MathUtils.degToRad(12)}
      enablePan
      panSpeed={lite ? 1.2 : 1}
      screenSpacePanning={false}
      zoomSpeed={0.9}
      rotateSpeed={lite ? 0.6 : 0.5}
      // Mouse works like a map: drag to move to other plots, right-drag to turn, scroll to zoom.
      mouseButtons={{ LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }}
      touches={{ ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }}
      onStart={() => {
        // The user takes over: any drag, swipe or scroll ends a fly-to, the intro or the drone lap.
        if (anim.current?.kind === "fly") anim.current = null;
        else stopTour();
      }}
    />
  );
}

/** Calls onReady after a few drawn frames (shaders compiled, first image on screen). */
function FirstFrames({ onReady }: { onReady?: () => void }) {
  const n = useRef(0);
  useFrame(() => {
    if (n.current > 3) return;
    n.current++;
    if (n.current === 3) onReady?.();
  });
  return null;
}

// ---------------------------------------------------------------- canvas

export default function ViewerScene(props: ViewerSceneProps) {
  const { site, units, sun, lite, reducedMotion } = props;
  const plotGeo = useMemo(() => buildPlots(units.filter((u) => u.geometry), site.centre), [units, site.centre]);
  useEffect(() => () => { plotGeo.geometry.dispose(); plotGeo.edges.dispose(); }, [plotGeo]);
  const radius = useMemo(() => buildSurfacesRadius(site), [site]);
  const selected = plotGeo.plots.find((p) => p.unit.id === props.selectedId) ?? null;
  const villaPlot = plotGeo.plots.find((p) => p.unit.id === props.villaId) ?? null;
  const showcase = useMemo(() => {
    const f = villaPlot ? plotFrame(villaPlot.unit, site.centre, site.plotFacts[villaPlot.unit.id]?.widthM) : null;
    return villaPlot && f ? { at: at(f.mid, 0), front: new THREE.Vector3(f.front.n[0], 0, -f.front.n[1]) } : null;
  }, [villaPlot, site.centre, site.plotFacts]);
  // Directions the approach roads run off to the horizon, so far landmarks keep clear of them.
  const roadBearings = useMemo(
    () =>
      toHorizon(site).flatMap((r) =>
        [r.line[0], r.line[r.line.length - 1]].filter((p) => Math.hypot(p[0], p[1]) > radius * 1.5).map((p) => (THREE.MathUtils.radToDeg(Math.atan2(p[0], p[1])) + 360) % 360),
      ),
    [site, radius],
  );
  const homeIds = useMemo(() => new Set((props.homes ?? []).map((h) => h.unitId)), [props.homes]);
  // Each home's footprint, fitted inside its own plot's outline.
  const slots = useMemo(() => {
    const m = new Map<string, HomeSlot>();
    for (const u of units) {
      if (!homeIds.has(u.id) || u.status !== "Sold") continue;
      const s = homeSlot(u, site.centre, site.plotFacts[u.id]?.widthM);
      if (s) m.set(u.id, s);
    }
    return m;
  }, [units, homeIds, site.centre, site.plotFacts]);
  const placed = useMemo(() => placeFacilities(site, props.facilities ?? []), [site, props.facilities]);
  // Trees give way where a facility stands.
  const siteForTrees = useMemo(
    () => ({ ...site, trees: site.trees.filter((t) => !placed.some((p) => Math.hypot(t[0] - p.at[0], t[1] - p.at[1]) < p.radius * 0.95)) }),
    [site, placed],
  );
  const raised = useMemo(() => {
    const r: Record<string, number> = {};
    if (props.hoveredId) r[props.hoveredId] = 1.15;
    if (props.selectedId) r[props.selectedId] = -1;
    return r;
  }, [props.hoveredId, props.selectedId]);
  const villa = plotGeo.plots.find((p) => p.unit.id === props.villaId) ?? null;
  const villaFacts: PlotFacts | undefined = villa ? site.plotFacts[villa.unit.id] : undefined;

  return (
    <Canvas
      frameloop={props.active ? "always" : "never"}
      shadows={{ type: THREE.PCFShadowMap }}
      dpr={lite ? [1, 1.5] : [1, 2]}
      gl={{ antialias: !lite, powerPreference: "high-performance", toneMappingExposure: 1.08 }}
      camera={{ fov: 40, near: 4, far: radius * 30, position: [0, radius, radius] }}
      aria-label={props.labels.description}
      role="img"
      onPointerMissed={() => props.onSelect(null)}
    >
      <Environment sun={sun} radius={radius} lite={lite} />
      <Ground radius={radius} />
      <SiteSurfaces site={siteForTrees} projectName={props.projectName} lite={lite} />
      {/* Plots answer clicks even during the intro: a click stops the tour and flies to the plot. */}
      <StatusPlots {...props} g={plotGeo} interactive />
      <BookedHomes units={units} homes={props.homes ?? []} slots={slots} hideId={villa?.unit.id ?? null} />
      <PlotLabels plots={plotGeo.plots} tile={props.labels.tile} lite={lite} slots={slots} raised={raised} homeIds={homeIds} />
      <Surroundings places={props.places} radius={radius} labels={props.placeLabels} show={!props.selectedId} roadBearings={roadBearings} />
      <PlotInfo plot={selected && props.villaId !== selected.unit.id ? selected : null} facts={selected ? site.plotFacts[selected.unit.id] : undefined} centre={site.centre} labels={props.labels} />
      <LabelAvoider />
      <FirstFrames onReady={props.onReady} />
      <Facilities placed={placed} labels={{ demo: props.facilitiesDemo ?? null }} show={!props.selectedId} />
      <RoadWidths site={site} text={props.labels.roadMark} />
      <MapLabels site={site} plots={plotGeo.plots} labels={props.labels} show={!props.selectedId} />
      {villa && villaFacts && <SampleVilla key={villa.unit.id} unit={villa.unit} facts={villaFacts} centre={site.centre} reducedMotion={reducedMotion} />}
      {props.labels.demo && (
        <Html position={villa ? villa.centre.clone().setY(16) : HIDDEN_AT} center zIndexRange={[40, 30]} style={{ pointerEvents: "none", display: villa ? "block" : "none" }}>
          <span className="viewer-chip text-xs">{props.labels.demo}</span>
        </Html>
      )}
      <CameraRig
        site={site}
        intro={props.intro}
        drone={props.drone}
        droneOn={props.droneOn}
        onDroneEnd={props.onDroneEnd}
        introRun={props.introRun}
        onIntroEnd={props.onIntroEnd}
        focus={selected ? selected.centre : null}
        showcase={showcase}
        command={props.command}
        compassRef={props.compassRef}
        radius={radius}
        reducedMotion={reducedMotion}
        lite={lite}
      />
    </Canvas>
  );
}

function StatusPlots(props: ViewerSceneProps & { g: PlotGeometry; interactive: boolean }) {
  const colors = useStatusColors();
  return (
    <Plots
      g={props.g}
      colors={colors}
      isVisible={props.isVisible}
      hoveredId={props.hoveredId}
      selectedId={props.selectedId}
      onHover={props.onHover}
      onSelect={props.onSelect}
      interactive={props.interactive}
      centre={props.site.centre}
      tooltip={props.labels.tooltip}
      hideLift={props.villaId === props.selectedId}
    />
  );
}

function buildSurfacesRadius(site: Site3D) {
  let r = 0;
  for (const a of site.boundary) for (const p of a.outer) r = Math.max(r, Math.hypot(p[0], p[1]));
  return r || 300;
}
