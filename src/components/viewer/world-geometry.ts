import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Site3D, Unit, UnitStatus } from "@/lib/data/types";

/**
 * Procedural geometry for the hero 3D viewer, built from the data layer.
 * Scene axes: x east, y up, -z north, metres, origin at the centre of the site.
 * Site3D points are [east, north] from the centre; unit outlines are CAD metres.
 */

export const HEIGHTS = { road: 0, marking: 0.03, pad: 0.15, green: 0.12, plot: 0.75, wall: 1.8 } as const;

type XY = readonly [number, number] | readonly number[];
type Area = Site3D["roads"][number];

/** [east, north] → scene vector at height h. */
export const at = (p: XY, h = 0) => new THREE.Vector3(p[0], h, -p[1]);

function shape(outer: readonly XY[], holes: readonly (readonly XY[])[] = []): THREE.Shape {
  const s = new THREE.Shape(outer.map((p) => new THREE.Vector2(p[0], p[1])));
  for (const h of holes) s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1]))));
  return s;
}

/** Flat shape (y = north in shape space) → ground slab `depth` tall with its top at `top`. */
function slab(s: THREE.Shape, depth: number, top: number): THREE.BufferGeometry {
  const g = depth > 0 ? new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }) : new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2); // shape north → -z, extrusion → +y
  g.translate(0, top - depth, 0);
  return g;
}

/** Merge geometries of any kind: drops the index and keeps only position and normal. */
export function mergeAll(list: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (list.length === 0) return null;
  const parts = list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(n.attributes)) if (k !== "position" && k !== "normal") n.deleteAttribute(k);
    if (!n.getAttribute("normal")) n.computeVertexNormals();
    return n;
  });
  const merged = mergeGeometries(parts, false);
  [...list, ...parts].forEach((g) => g.dispose());
  return merged;
}

const areas = (list: Area[], depth: number, top: number) =>
  mergeAll(list.map((a) => slab(shape(a.outer, a.holes), depth, top)));

/** Flat quad strip along a polyline (roads, markings). */
function strip(a: XY, b: XY, width: number, y: number, out: number[]) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-3) return;
  const nx = (-dy / len) * (width / 2), ny = (dx / len) * (width / 2);
  const p = [
    [a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny],
    [a[0] - nx, a[1] - ny], [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny],
  ];
  for (const [x, n] of p) out.push(x, y, -n);
}

function flat(positions: number[]): THREE.BufferGeometry | null {
  if (positions.length === 0) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.computeVertexNormals();
  return g;
}

/** Points every `step` metres along a polyline, with the direction there. */
function* along(line: readonly XY[], step: number, start = 0) {
  let acc = 0, next = start;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len === 0) continue;
    const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len] as const;
    while (next <= acc + len) {
      const t = next - acc;
      yield { p: [a[0] + d[0] * t, a[1] + d[1] * t] as const, d };
      next += step;
    }
    acc += len;
  }
}

export type SurfaceGeometry = {
  roads: THREE.BufferGeometry | null;
  pads: THREE.BufferGeometry | null;
  greens: THREE.BufferGeometry | null;
  markings: THREE.BufferGeometry | null;
  /** Unit box per wall segment: position, rotation, length. */
  wall: { x: number; z: number; angle: number; length: number }[];
  radius: number;
};

/**
 * Approach roads in the drawing stop where the drawing stops. Carry each end
 * that leads away from the site on in its own direction, to the horizon, so the
 * roads read as roads and not cut strips.
 */
export function toHorizon(site: Site3D): Site3D["approachRoads"] {
  let r = 0;
  for (const a of site.boundary) for (const p of a.outer) r = Math.max(r, Math.hypot(p[0], p[1]));
  const L = Math.max(600, r * 7);
  return site.approachRoads.map((road) => {
    const line = road.line.map((p) => [p[0], p[1]] as [number, number]);
    if (line.length < 2) return road;
    const extend = (end: [number, number], prev: [number, number]) => {
      const dx = end[0] - prev[0], dy = end[1] - prev[1];
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len, uy = dy / len;
      // Only ends heading away from the site centre go on.
      if (ux * end[0] + uy * end[1] <= 0) return null;
      return [end[0] + ux * L, end[1] + uy * L] as [number, number];
    };
    const head = extend(line[0], line[1]);
    const tail = extend(line[line.length - 1], line[line.length - 2]);
    return { ...road, line: [...(head ? [head] : []), ...line, ...(tail ? [tail] : [])] };
  });
}

export function buildSurfaces(site: Site3D): SurfaceGeometry {
  const road: number[] = [];
  const approach = toHorizon(site);
  for (const r of approach)
    // Approach roads sit clearly below the site's road slabs (no coplanar overlap at
    // the gates) and clearly above the field, so far away nothing shimmers.
    for (let i = 0; i < r.line.length - 1; i++) strip(r.line[i], r.line[i + 1], r.widthM, HEIGHTS.road - 0.15, road);
  const roads = mergeAll([areas(site.roads, 0, HEIGHTS.road), flat(road)].filter(Boolean) as THREE.BufferGeometry[]);

  // Centre dashes 3 m on / 3 m off; solid edge lines on roads 12 m and wider.
  const marks: number[] = [];
  const lines = [
    ...site.internalRoads.map((r) => ({ r, y: HEIGHTS.marking })),
    ...approach.map((r) => ({ r, y: HEIGHTS.road - 0.12 })),
  ];
  for (const { r, y } of lines) {
    for (const { p, d } of along(r.line, 6, 1.5)) strip(p, [p[0] + d[0] * 3, p[1] + d[1] * 3], 0.18, y, marks);
    if (r.widthM < 12) continue;
    // Edge lines follow every segment, so a bent road keeps them on the asphalt.
    for (let i = 0; i < r.line.length - 1; i++) {
      const [a, b] = [r.line[i], r.line[i + 1]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 1e-3) continue;
      const off = r.widthM / 2 - 0.7;
      const n = [(-(b[1] - a[1]) / len) * off, ((b[0] - a[0]) / len) * off];
      for (const s of [1, -1]) strip([a[0] + n[0] * s, a[1] + n[1] * s], [b[0] + n[0] * s, b[1] + n[1] * s], 0.14, y, marks);
    }
  }

  const wall: SurfaceGeometry["wall"] = [];
  for (const line of site.wall)
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < 0.05) continue;
      wall.push({ x: (a[0] + b[0]) / 2, z: -(a[1] + b[1]) / 2, angle: Math.atan2(b[1] - a[1], b[0] - a[0]), length });
    }

  let r = 0;
  for (const a of site.boundary) for (const p of a.outer) r = Math.max(r, Math.hypot(p[0], p[1]));

  return {
    roads,
    pads: areas(site.pads, HEIGHTS.pad, HEIGHTS.pad),
    greens: areas([...site.greens, ...site.commons], HEIGHTS.green, HEIGHTS.green),
    markings: flat(marks),
    wall,
    radius: r,
  };
}

// ---------------------------------------------------------------- plots

export type PlotMeta = {
  unit: Unit;
  /** Centre on the plot top, scene coordinates. */
  centre: THREE.Vector3;
  /** Vertex range in the merged geometry. */
  start: number;
  count: number;
};

export type PlotGeometry = {
  geometry: THREE.BufferGeometry;
  /** Top outline of every plot, for a soft edge line. */
  edges: THREE.BufferGeometry;
  plots: PlotMeta[];
  /** Triangle index → index into `plots`. */
  triangleToPlot: Uint16Array;
};

/** All plots as one mesh (one draw call) with a colour per vertex. */
export function buildPlots(units: Unit[], centre: XY): PlotGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const plots: PlotMeta[] = [];
  const edge: number[] = [];
  let start = 0;
  for (const unit of units) {
    if (!unit.geometry) continue;
    const ring = unit.geometry.polygon.map((p) => [p[0] - centre[0], p[1] - centre[1]] as const);
    // Inset a little so neighbouring plots read as separate tiles.
    const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length;
    const cy = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    const inset = ring.map((p) => {
      const dx = p[0] - cx, dy = p[1] - cy, len = Math.hypot(dx, dy) || 1;
      return [p[0] - (dx / len) * 0.35, p[1] - (dy / len) * 0.35] as const;
    });
    const solid = slab(shape(inset), HEIGHTS.plot - HEIGHTS.pad, HEIGHTS.plot);
    const g = solid.index ? solid.toNonIndexed() : solid;
    for (let i = 0; i < inset.length; i++) {
      const a = inset[i], b = inset[(i + 1) % inset.length];
      edge.push(a[0], HEIGHTS.plot + 0.01, -a[1], b[0], HEIGHTS.plot + 0.01, -b[1]);
    }
    const count = g.getAttribute("position").count;
    const [lx, ly] = unit.geometry.labelPoint;
    plots.push({ unit, centre: at([lx - centre[0], ly - centre[1]], HEIGHTS.plot), start, count });
    start += count;
    parts.push(g);
  }
  const geometry = mergeGeometries(parts, false) ?? new THREE.BufferGeometry();
  parts.forEach((g) => g.dispose());
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(start * 3), 3));
  const triangleToPlot = new Uint16Array(start / 3);
  plots.forEach((p, i) => triangleToPlot.fill(i, p.start / 3, (p.start + p.count) / 3));
  geometry.computeBoundingSphere();
  const edges = new THREE.BufferGeometry();
  edges.setAttribute("position", new THREE.Float32BufferAttribute(edge, 3));
  return { geometry, edges, plots, triangleToPlot };
}

/** Fill the colour attribute: status colour, or a muted tone for plots filtered out. */
export function paintPlots(
  g: PlotGeometry,
  colors: Record<UnitStatus, THREE.Color> & { muted: THREE.Color },
  visible: (u: Unit) => boolean,
) {
  const attr = g.geometry.getAttribute("color") as THREE.BufferAttribute;
  const arr = attr.array as Float32Array;
  const pos = g.geometry.getAttribute("position") as THREE.BufferAttribute;
  for (const p of g.plots) {
    const c = visible(p.unit) ? colors[p.unit.status] : colors.muted;
    for (let v = p.start; v < p.start + p.count; v++) {
      // Sides a touch darker than the top, so tiles read in flat light.
      const side = pos.getY(v) < HEIGHTS.plot - 0.01 ? 0.78 : 1;
      arr[v * 3] = c.r * side;
      arr[v * 3 + 1] = c.g * side;
      arr[v * 3 + 2] = c.b * side;
    }
  }
  attr.needsUpdate = true;
}

/** A plot outline relative to the site centre, [east, north]. */
export const localRing = (unit: Unit, centre: XY) =>
  (unit.geometry?.polygon ?? []).map((p) => [p[0] - centre[0], p[1] - centre[1]] as const);

/** Extruded copy of one plot (hover lift, selection). */
export function plotSolid(unit: Unit, centre: XY, height: number): THREE.BufferGeometry | null {
  const ring = localRing(unit, centre);
  return ring.length ? slab(shape(ring), height, height) : null;
}

/** Angle (radians, about +y) of the plot's longest edge, so a house can sit square on it. */
export function plotAngle(unit: Unit): number {
  const r = unit.geometry?.polygon ?? [];
  let best = 0, len = -1;
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > len) { len = l; best = Math.atan2(b[1] - a[1], b[0] - a[0]); }
  }
  return best;
}

type V2 = [number, number];

/**
 * The plot as an oriented rectangle relative to the site centre: its front edge
 * (the one towards the road it faces), a side edge and the middle.
 */
export function plotFrame(unit: Unit, centre: readonly number[], widthM?: number) {
  if (!unit.geometry) return null;
  const pts = unit.geometry.polygon.map((p): V2 => [p[0] - centre[0], p[1] - centre[1]]);
  const a = plotAngle(unit);
  const u: V2 = [Math.cos(a), Math.sin(a)], v: V2 = [-Math.sin(a), Math.cos(a)];
  const dot = (p: V2, d: V2) => p[0] * d[0] + p[1] * d[1];
  const ss = pts.map((p) => dot(p, u)), ts = pts.map((p) => dot(p, v));
  const [s0, s1, t0, t1] = [Math.min(...ss), Math.max(...ss), Math.min(...ts), Math.max(...ts)];
  const c = (s: number, t: number): V2 => [s * u[0] + t * v[0], s * u[1] + t * v[1]];
  const neg = (d: V2): V2 => [-d[0], -d[1]];
  const edges = [
    { n: u, a: c(s1, t0), b: c(s1, t1), len: t1 - t0 },
    { n: neg(u), a: c(s0, t0), b: c(s0, t1), len: t1 - t0 },
    { n: v, a: c(s0, t1), b: c(s1, t1), len: s1 - s0 },
    { n: neg(v), a: c(s0, t0), b: c(s1, t0), len: s1 - s0 },
  ];
  const toward: Record<Unit["facing"], V2> = { East: [1, 0], West: [-1, 0], North: [0, 1], South: [0, -1] };
  const f = toward[unit.facing];
  // The front is the frontage (the edge as long as the plot's width, from the
  // layout) on the side the plot faces; the compass facing alone can pick a long
  // side of a plot that is turned on the grid.
  const pool = widthM == null ? edges : [...edges].sort((p, q) => Math.abs(p.len - widthM) - Math.abs(q.len - widthM)).slice(0, 2);
  const front = pool.reduce((best, e) => (dot(e.n, f) > dot(best.n, f) ? e : best));
  const side = edges.find((e) => Math.abs(dot(e.n, front.n)) < 0.5)!;
  return { front, side, mid: c((s0 + s1) / 2, (t0 + t1) / 2) };
}

function inside(p: V2, ring: readonly V2[]) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/**
 * Where a home stands on its plot, inside the plot's own outline: setback 1.5 m
 * at the back, a front yard to the road, side margins of 1.2 m. The footprint is
 * shrunk until all of it, front wall included, is inside the plot; a plot too
 * odd to hold one returns null and stays empty rather than build on a neighbour.
 *
 * Returned in [east, north] relative to the site centre; `rotY` turns a model
 * drawn with +z to the road onto the plot.
 */
export function homeSlot(unit: Unit, centre: readonly number[], widthM?: number) {
  const f = plotFrame(unit, centre, widthM);
  if (!f) return null;
  const ring = localRing(unit, centre) as unknown as V2[];
  const n = f.front.n;
  const t: V2 = [-n[1], n[0]];
  const width = f.front.len, depth = f.side.len;
  const at2 = (along: number, out: number): V2 => [f.mid[0] + t[0] * along + n[0] * out, f.mid[1] + t[1] * along + n[1] * out];
  const fits = (W: number, D: number, z: number) =>
    [[-W / 2, z - D / 2], [W / 2, z - D / 2], [W / 2, z + D / 2], [-W / 2, z + D / 2]].every(([a, o]) => inside(at2(a, o), ring));
  let W = Math.max(4, width - 2.4), D = Math.min(12, depth * 0.55);
  const back = 1.5;
  // A front wall along the frontage, stepped in where the plot is not square.
  let wall: { at: V2; width: number } | null = null;
  for (let step = 0; step < 6 && !wall; step++) {
    const z = depth / 2 - 0.5 - step * 0.5, w = (width - 0.8) * (1 - step * 0.06);
    if (fits(w, 0.3, z)) wall = { at: at2(0, z), width: w };
  }
  for (let k = 0; k < 10; k++) {
    // On a skewed plot the house slides forward off the back corner before it shrinks.
    for (const extra of [0, 1.5, 3]) {
      const z = -(depth / 2 - back - extra - D / 2);
      if (!fits(W, D, z)) continue;
      const yard = depth - back - extra - D;
      return {
        W, D, width, depth,
        house: at2(0, z),
        wall,
        yard: at2(0, depth / 2 - yard / 2),
        yardLen: yard,
        rotY: Math.atan2(n[0], -n[1]),
      };
    }
    W *= 0.92; D *= 0.92;
  }
  return null;
}


export type HomeSlot = NonNullable<ReturnType<typeof homeSlot>>;

/** Outline of one plot just above its top, for hover and selection. */
export function plotOutline(unit: Unit, centre: XY, lift = 0.05): THREE.Vector3[] {
  if (!unit.geometry) return [];
  const pts = unit.geometry.polygon.map((p) => at([p[0] - centre[0], p[1] - centre[1]], HEIGHTS.plot + lift));
  return [...pts, pts[0]];
}

/** Zones (first survey number) with the middle of their plots, for map labels. */
export function zoneCentres(plots: PlotMeta[]) {
  const zones = new Map<string, { sum: THREE.Vector3; n: number; available: number }>();
  for (const p of plots) {
    const z = p.unit.surveyNos[0];
    if (!z) continue;
    const e = zones.get(z) ?? { sum: new THREE.Vector3(), n: 0, available: 0 };
    e.sum.add(p.centre);
    e.n++;
    if (p.unit.status === "Available") e.available++;
    zones.set(z, e);
  }
  return [...zones].map(([zone, e]) => ({ zone, centre: e.sum.divideScalar(e.n), plots: e.n, available: e.available }));
}
