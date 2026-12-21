"use client";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Html } from "@react-three/drei";
import { Briefcase, Building2, Factory, GraduationCap, Hospital, Landmark, Plane, Route, School, Store, TrainFront, Trees } from "lucide-react";
import type { Place, PlaceKind } from "@/lib/data/types";
import { Kit, kitMaterials, type MaterialKey } from "./model-kit";
import { HORIZON_KINDS, landmark } from "./scene-landmarks";

/** Places further than this are not modelled; they get a direction tag on the horizon. */
const MODEL_LIMIT_M = 2500;

const ICON: Record<PlaceKind, typeof School> = {
  school: School,
  college: GraduationCap,
  hospital: Hospital,
  market: Store,
  township: Building2,
  office: Briefcase,
  industry: Factory,
  temple: Landmark,
  park: Trees,
  airport: Plane,
  station: TrainFront,
  expressway: Route,
};

/** Deterministic 0..1, so the same place always looks the same. */
const rand = (seed: string, k: number) => {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const s = Math.sin(h * 0.0001 + k * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

/** Scene position of a bearing (degrees clockwise from north) and distance. */
export function placePosition(p: Pick<Place, "bearingDeg" | "distanceM">, distance = p.distanceM) {
  const b = THREE.MathUtils.degToRad(p.bearingDeg);
  return new THREE.Vector3(Math.sin(b) * distance, 0, -Math.cos(b) * distance);
}

type Box = { w: number; h: number; d: number; x: number; y: number; z: number; color: string; key?: MaterialKey };

/** Floors as solid bands with a recessed glass ribbon each: reads as windows from far away. */
function tower(out: Box[], x: number, z: number, w: number, d: number, floors: number, wall: string, glass = "#56707e", balconies = floors > 3) {
  const fh = 3.2;
  const H = floors * fh;
  for (let f = 0; f < floors; f++) {
    out.push({ w, h: fh * 0.58, d, x, y: f * fh + fh * 0.29, z, color: wall });
    out.push({ w: w - 0.5, h: fh * 0.42, d: d - 0.5, x, y: f * fh + fh * 0.79, z, color: glass, key: "glass" });
    // Balconies on the front face, alternating sides.
    if (balconies && f > 0) {
      const bx = x + (f % 2 ? -w * 0.22 : w * 0.22);
      out.push({ w: w * 0.36, h: 0.18, d: 1.5, x: bx, y: f * fh + 0.09, z: z + d / 2 + 0.75, color: wall });
      out.push({ w: w * 0.36, h: 0.9, d: 0.05, x: bx, y: f * fh + 0.63, z: z + d / 2 + 1.48, color: "#a9bcc6", key: "glass" });
    }
  }
  // Mullions running the full height.
  for (let t = -w / 2 + 3; t < w / 2 - 1; t += 3) {
    out.push({ w: 0.12, h: H, d: 0.12, x: x + t, y: H / 2, z: z + d / 2 - 0.2, color: "#3b3d40", key: "metal" });
    out.push({ w: 0.12, h: H, d: 0.12, x: x + t, y: H / 2, z: z - d / 2 + 0.2, color: "#3b3d40", key: "metal" });
  }
  out.push({ w: w + 0.4, h: 0.6, d: d + 0.4, x, y: H + 0.3, z, color: wall }); // parapet / roof
  if (floors > 3) {
    out.push({ w: w * 0.3, h: 3, d: d * 0.3, x, y: H + 2.1, z, color: wall }); // lift and stair room
    out.push({ w: 2.2, h: 1.6, d: 2.2, x: x + w * 0.3, y: H + 1.4, z: z - d * 0.25, color: "#2a2a2a" }); // water tanks
  }
}

/** A cluster of simple architectural-model blocks for one kind of place, around (0, 0). Returns its height. */
function cluster(p: Place, out: Box[]): number {
  const r = (k: number) => rand(p.id, k);
  const pad = (w: number, d: number, color = "#ddd6ca") => out.push({ w, h: 0.15, d, x: 0, y: 0.075, z: 0, color });
  switch (p.kind) {
    case "school":
    case "college": {
      const big = p.kind === "college";
      pad(big ? 150 : 110, big ? 110 : 80);
      tower(out, -12, -18, big ? 70 : 52, 14, big ? 3 : 2, "#efe4cf", "#5d6f78");
      tower(out, -40, 4, 14, 34, big ? 3 : 2, "#efe4cf", "#5d6f78");
      out.push({ w: 46, h: 0.2, d: 34, x: 22, y: 0.2, z: 18, color: "#c26a4a" }); // playground track
      out.push({ w: 38, h: 0.24, d: 26, x: 22, y: 0.22, z: 18, color: "#7fa35a" }); // field
      return big ? 12 : 9;
    }
    case "hospital":
      pad(90, 80);
      tower(out, 0, -6, 34, 24, 6, "#f7f7f4", "#4f6f86");
      tower(out, -26, 14, 18, 18, 3, "#f7f7f4", "#4f6f86");
      out.push({ w: 6, h: 0.3, d: 1.6, x: 0, y: 19.8, z: -6, color: "#d64545" }); // red cross on the roof
      out.push({ w: 1.6, h: 0.3, d: 6, x: 0, y: 19.8, z: -6, color: "#d64545" });
      return 21;
    case "market": {
      pad(130, 40);
      const tones = ["#f2e1c8", "#e9cfb6", "#f6ead9", "#e4d6c4"];
      for (let i = 0; i < 9; i++) tower(out, -56 + i * 14, 0, 12, 16, 1 + Math.round(r(i)), tones[i % tones.length], "#6b5d52");
      return 8;
    }
    case "township": {
      pad(140, 120);
      let top = 0;
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++) {
          if (r(i * 3 + j) < 0.18) continue;
          const floors = 6 + Math.round(r(i * 7 + j * 3) * 8);
          top = Math.max(top, floors * 3.2);
          tower(out, -42 + i * 42, -36 + j * 36, 18, 16, floors, r(i + j) > 0.5 ? "#f4efe6" : "#ebe2d4");
        }
      return top + 2;
    }
    case "office": {
      pad(110, 90);
      let top = 0;
      [[-30, -20], [12, -10], [-6, 26]].forEach(([x, z], i) => {
        const floors = 9 + Math.round(r(i) * 8);
        top = Math.max(top, floors * 3.2);
        tower(out, x, z, 24, 22, floors, "#cfd8de", "#3f5a6b");
      });
      return top + 2;
    }
    case "industry":
      pad(200, 130, "#d2ccc2");
      for (let i = 0; i < 4; i++) {
        const x = -66 + (i % 2) * 90, z = -34 + Math.floor(i / 2) * 64;
        out.push({ w: 70, h: 9, d: 40, x, y: 4.5, z, color: "#c9c6c0" });
        out.push({ w: 72, h: 1.2, d: 42, x, y: 9.6, z, color: "#9aa3a8" }); // roof
      }
      out.push({ w: 3, h: 26, d: 3, x: 80, y: 13, z: 40, color: "#b8b2a9" }); // chimney
      return 26;
    case "temple":
      pad(50, 50, "#e8dcc6");
      out.push({ w: 20, h: 3, d: 20, x: 0, y: 1.5, z: 0, color: "#e9d3ad" });
      out.push({ w: 12, h: 7, d: 12, x: 0, y: 6.5, z: 0, color: "#f0dcb8" });
      out.push({ w: 8, h: 6, d: 8, x: 0, y: 13, z: 0, color: "#e8c48f" });
      out.push({ w: 4, h: 5, d: 4, x: 0, y: 18.5, z: 0, color: "#e0b170" });
      return 21;
    case "park":
      pad(90, 70, "#8fb066");
      return 4;
    default:
      return 0;
  }
}

/**
 * How far out a far landmark is drawn: on the horizon, scaled to the site, and
 * always beyond the nearest places (`nearMax`, metres) plus the landmark's own
 * reach towards the site, so nothing overlaps.
 */
export function horizonDistance(p: Place, radius: number, nearMax = 0) {
  const reach = p.kind === "airport" ? 260 : p.kind === "station" ? 120 : 60;
  const base = p.kind === "airport" ? radius * 4.8 : p.kind === "expressway" ? radius * 3.6 : radius * 3.4;
  return Math.max(base, nearMax + reach + 90);
}

/** Half the angle (degrees) a horizon landmark covers seen from the site; roads keep out of it. */
const HALF_WIDTH_DEG: Partial<Record<PlaceKind, number>> = { airport: 20, station: 11 };

/**
 * The bearing a horizon landmark is drawn at: its real bearing, turned just
 * enough that no approach road (bearings in `roads`) runs through it.
 */
export function clearBearing(p: Place, roads: readonly number[], taken: readonly number[] = []) {
  const half = HALF_WIDTH_DEG[p.kind];
  if (!half) return p.bearingDeg;
  const diff = (a: number, b: number) => ((a - b + 540) % 360) - 180;
  for (let step = 0; step <= 180; step += 2)
    for (const s of [1, -1]) {
      const b = (p.bearingDeg + s * step + 360) % 360;
      // Clear of every approach road, and of places already modelled in that direction.
      if (roads.every((r) => Math.abs(diff(b, r)) > half) && taken.every((t) => Math.abs(diff(b, t)) > half * 0.7)) return b;
    }
  return p.bearingDeg;
}

/** All modelled places merged into one mesh per material. */
function buildGeometry(places: { place: Place; at: THREE.Vector3 }[]) {
  const kit = new Kit();
  const heights: number[] = [];
  for (const { place: p, at: pos } of places) {
    // Face the place towards the site, so its front reads from the plots.
    const turn = Math.atan2(-pos.x, -pos.z);
    kit.at(pos.x, 0, pos.z, turn);
    const detailed = landmark(kit, p.kind);
    const boxes: Box[] = [];
    heights.push(detailed ?? cluster(p, boxes));
    // Everyday fabric around a town place: a scatter of small homes and shops.
    if (p.kind !== "park" && !HORIZON_KINDS.has(p.kind)) {
      const n = p.kind === "industry" ? 4 : 10 + Math.floor(rand(p.id, 99) * 8);
      const reach = p.kind === "school" || p.kind === "college" || p.kind === "hospital" ? 110 : 95;
      for (let i = 0; i < n; i++) {
        const a = rand(p.id, 200 + i) * Math.PI * 2, d = reach + rand(p.id, 300 + i) * 90;
        const w = 8 + rand(p.id, 400 + i) * 6, dd = 9 + rand(p.id, 500 + i) * 6;
        const floors = 1 + Math.floor(rand(p.id, 600 + i) * 3);
        const tone = ["#f3ede2", "#ece1cf", "#f6f1ea", "#e6d9c7"][i % 4];
        tower(boxes, Math.cos(a) * d, Math.sin(a) * d, w, dd, floors, tone, "#6a6560");
      }
    }
    for (const b of boxes) kit.box(b.key ?? "paint", b.color, b.w, b.h, b.d, b.x, b.y - b.h / 2, b.z);
  }
  return { parts: kit.build(), heights };
}

export type PlaceLabels = { name: (p: Place) => string; distance: (p: Place) => string; demo: string | null };

/**
 * The neighbourhood around the site: sample (or, later, real) schools,
 * hospitals, markets and towns as clean model blocks with a tag each, and a
 * direction tag on the horizon for anything too far to model.
 */
export function Surroundings({ places, radius, labels, show, roadBearings = [] }: { places: Place[]; radius: number; labels: PlaceLabels; show: boolean; roadBearings?: readonly number[] }) {
  // Near places at their real spot; big far landmarks (airport, station,
  // expressway) on the horizon in their real direction; anything else far gets a tag only.
  const modelled = useMemo(() => {
    const near = places.filter((p) => p.distanceM <= MODEL_LIMIT_M);
    // Horizon landmarks sit beyond every near place; they keep clear of the roads and of each other,
    // turning as little as they can so the direction stays true.
    const taken: number[] = [];
    const nearMax = Math.max(0, ...near.map((p) => p.distanceM));
    const far = places.filter((p) => p.distanceM > MODEL_LIMIT_M && HORIZON_KINDS.has(p.kind)).map((p) => {
      const bearingDeg = clearBearing(p, roadBearings, taken);
      taken.push(bearingDeg);
      return { place: p, at: placePosition({ ...p, bearingDeg }, horizonDistance(p, radius, nearMax)) };
    });
    return [...near.map((p) => ({ place: p, at: placePosition(p) })), ...far];
  }, [places, radius, roadBearings]);
  const far = useMemo(() => places.filter((p) => p.distanceM > MODEL_LIMIT_M && !HORIZON_KINDS.has(p.kind)), [places]);
  const { parts, heights } = useMemo(() => buildGeometry(modelled), [modelled]);
  const materials = useMemo(() => kitMaterials(), []);
  useEffect(() => () => parts.forEach((g) => g.dispose()), [parts]);

  const tag = (p: Place, pos: THREE.Vector3, farAway: boolean) => {
    const Icon = ICON[p.kind];
    return (
      // Always mounted, hidden with CSS: drei Html must not mount/unmount on state changes.
      <Html key={p.id} position={pos} center zIndexRange={[15, 0]} style={{ pointerEvents: "none", opacity: show ? 1 : 0, transition: "opacity 200ms" }}>
        <div className="viewer-chip-wrap" data-scene-label={1}>
          <div className="viewer-chip whitespace-nowrap">
            <span className="viewer-chip-badge">
              <Icon className="size-3" aria-hidden />
            </span>
            {labels.name(p)}
            <span className="text-[0.7rem] font-normal opacity-75">
              {farAway ? "→ " : ""}
              {labels.distance(p)}
            </span>
            {labels.demo && <span className="rounded-full border border-current px-1.5 text-[0.65rem] opacity-70">{labels.demo}</span>}
          </div>
          <span className="viewer-chip-stem" aria-hidden />
        </div>
      </Html>
    );
  };

  return (
    <>
      {[...parts.entries()].map(([key, geo]) => (
        <mesh key={key} geometry={geo} material={materials[key]} castShadow={key !== "glass"} receiveShadow />
      ))}
      {modelled.map((m, i) => tag(m.place, m.at.clone().setY(heights[i] + 10), m.place.distanceM > MODEL_LIMIT_M))}
      {/* Far places sit at the edge of the view, in their real direction. */}
      {far.map((p) => tag(p, placePosition(p, radius * 2.6).setY(6), true))}
    </>
  );
}
