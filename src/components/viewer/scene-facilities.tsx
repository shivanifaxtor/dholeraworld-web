"use client";
import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Facility, FacilityKind, Site3D } from "@/lib/data/types";
import { ContentIcon } from "@/components/common/icons";
import { FlatText, type V2 } from "./flat-text";
import { Kit, kitMaterials } from "./model-kit";
import { HEIGHTS } from "./world-geometry";

// ---------------------------------------------------------------- placement

type Ring = readonly (readonly number[])[];

function inside(p: V2, ring: Ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Distance from p to the ring's edges, and the direction of the nearest edge. */
function clearance(p: V2, ring: Ring): { d: number; dir: V2 } {
  let best = { d: Infinity, dir: [1, 0] as V2 };
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const L2 = ex * ex + ey * ey || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / L2));
    const d = Math.hypot(p[0] - (a[0] + t * ex), p[1] - (a[1] + t * ey));
    if (d < best.d) best = { d, dir: [ex / Math.sqrt(L2), ey / Math.sqrt(L2)] };
  }
  return best;
}

function area(ring: Ring) {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s / 2);
}

export type PlacedFacility = { facility: Facility; at: V2; radius: number; rotation: number };

/**
 * Puts each facility, in the order the data lists them, on the largest open
 * green still free, at the point of the green farthest from its edges, turned
 * square to its nearest edge. Nothing about the site is hand-placed: a new
 * layout or facility list places itself.
 */
export function placeFacilities(site: Site3D, facilities: Facility[]): PlacedFacility[] {
  const greens = [...site.greens, ...site.commons].map((g) => g.outer).filter((r) => area(r) > 250).sort((a, b) => area(b) - area(a));
  // Buildings already standing on the greens (the community centre and its parking) are kept clear.
  const blocks = site.community ? [site.community.building, site.community.parking] : [];
  const blocked = (p: V2) =>
    blocks.reduce((m, r) => {
      const dx = Math.max(Math.abs(p[0] - r.centre[0]) - r.size[0] / 2 - 3, 0);
      const dy = Math.max(Math.abs(p[1] - r.centre[1]) - r.size[1] / 2 - 3, 0);
      return Math.min(m, Math.hypot(dx, dy));
    }, Infinity);
  // The roomiest spot on each green; greens are then handed out roomiest first.
  const spots = greens
    .map((ring) => {
      const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const step = Math.max(1, Math.min(x1 - x0, y1 - y0) / 24);
      let best: { p: V2; d: number; dir: V2 } | null = null;
      for (let x = x0 + step / 2; x < x1; x += step)
        for (let y = y0 + step / 2; y < y1; y += step) {
          const p: V2 = [x, y];
          if (!inside(p, ring)) continue;
          const c = clearance(p, ring);
          const d = Math.min(c.d, blocked(p));
          if (!best || d > best.d) best = { p, d, dir: c.dir };
        }
      return best;
    })
    .filter((b): b is { p: V2; d: number; dir: V2 } => !!b && b.d > 4)
    .sort((a, b) => b.d - a.d);
  const out: PlacedFacility[] = [];
  facilities.forEach((facility, i) => {
    const best = spots[i];
    if (best) out.push({ facility, at: best.p, radius: best.d, rotation: Math.atan2(best.dir[1], best.dir[0]) });
  });
  return out;
}

// ---------------------------------------------------------------- models (local metres, ground at y 0)

const C = { sand: "#d9b98a", marble: "#f3efe6", saffron: "#e8892c", rubber: "#c4553f", rubberB: "#3f7fb0", metal: "#4a4d52", deck: "#c9b79c", water: "#4aa8cf", wood: "#8b5a35", leaf: "#5f9442", path: "#d8cdbb", roof: "#9a4b32" };

function temple(k: Kit, s: number) {
  const f = Math.min(1, s / 11);
  const step = (w: number, d: number, y: number) => k.box("stone", C.sand, w * f, 0.35, d * f, 0, y, 0);
  step(16, 20, 0); step(14.5, 18.5, 0.35); step(13, 17, 0.7);
  const y = 1.05;
  // Mandapa (hall) at the front with pillars and a stepped roof.
  for (const x of [-4.5, -1.5, 1.5, 4.5]) for (const z of [2, 7]) k.cylinder("stone", C.marble, 0.32 * f, 3.6, x * f, y, z * f, 10);
  k.box("stone", C.marble, 11 * f, 0.5, 7 * f, 0, y + 3.6, 4.5 * f);
  k.box("stone", C.sand, 9 * f, 0.5, 5.5 * f, 0, y + 4.1, 4.5 * f);
  k.cylinder("stone", C.marble, 2.2 * f, 1.4, 0, y + 4.6, 4.5 * f, 16, 0.4 * f);
  // Garbhagriha (sanctum) and its shikhara: stacked tapering tiers and a kalash.
  k.box("stone", C.marble, 7 * f, 4.2, 7 * f, 0, y, -3.5 * f);
  k.box("wood", C.wood, 1.4 * f, 2.6, 0.1, 0, y, (-3.5 + 3.5) * f + 0.05);
  let ty = y + 4.2, w = 7.4;
  for (let i = 0; i < 6; i++) {
    k.box("stone", i % 2 ? C.sand : C.marble, w * f, 1.1, w * f, 0, ty, -3.5 * f);
    ty += 1.1;
    w *= 0.8;
  }
  k.cylinder("stone", C.sand, 1.1 * f, 2.2, 0, ty, -3.5 * f, 4, 0.15);
  k.sphere("metal", "#d8a530", 0.45, 0, ty + 2.6, -3.5 * f);
  k.cylinder("metal", C.metal, 0.06, 3, 0.3, ty + 2.2, -3.5 * f, 6);
  k.box("fabric", C.saffron, 1.4, 0.8, 0.04, 1.0, ty + 4.2, -3.5 * f);
  // Lamps by the steps.
  for (const x of [-6, 6]) k.cylinder("light", "#ffe6b0", 0.25, 1.2, x * f, 0, 10.5 * f, 8);
}

function pool(k: Kit, s: number) {
  const L = Math.min(25, s * 1.5), B = Math.min(12, s * 0.8);
  k.box("stone", C.deck, L + 6, 0.2, B + 6, 0, 0, 0);
  k.box("stone", "#e9e4da", L + 0.8, 0.28, B + 0.8, 0, 0, 0); // coping
  k.box("glass", C.water, L, 0.3, B, 0, 0.02, 0);
  for (let i = 1; i < 5; i++) k.box("paint", "#ffffff", L, 0.04, 0.08, 0, 0.33, -B / 2 + (i * B) / 5);
  // Loungers and umbrellas along one side.
  for (let i = 0; i < 4; i++) {
    const x = -L / 2 + 2 + i * (L - 4) / 3;
    k.box("fabric", "#f1ece2", 0.7, 0.35, 1.9, x, 0.2, B / 2 + 1.8);
    k.cylinder("metal", C.metal, 0.05, 2.4, x + 0.8, 0.2, B / 2 + 2.4, 6);
    k.cylinder("fabric", i % 2 ? "#e8892c" : "#f3efe6", 1.2, 0.35, x + 0.8, 2.5, B / 2 + 2.4, 12, 0.05);
  }
  // Small changing room.
  k.box("paint", "#f5f1ea", 4, 2.8, 2.6, L / 2 + 1, 0.2, -B / 2 - 1.2);
  k.box("wood", C.wood, 4.4, 0.2, 3, L / 2 + 1, 3, -B / 2 - 1.2);
}

function playground(k: Kit, s: number) {
  const R = Math.min(10, s * 0.8);
  k.box("fabric", C.rubber, R * 2, 0.08, R * 1.6, 0, 0, 0);
  k.box("fabric", C.rubberB, R * 0.9, 0.09, R * 0.7, -R * 0.45, 0, -R * 0.35);
  // Slide tower.
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box("metal", "#e0b43a", 0.15, 3.2, 0.15, x, 0, z);
  k.box("wood", C.wood, 2.4, 0.2, 2.4, 0, 1.8, 0);
  k.gable("roof", "#d4483b", 2.8, 1.2, 2.8, 0, 3.2, 0);
  k.box("metal", "#3aa0d8", 0.9, 0.12, 3.6, 0, 0.9, 2.6, 0, -0.5);
  // Swings.
  const sx = R * 0.5;
  k.box("metal", C.metal, 0.12, 2.6, 0.12, sx - 1.8, 0, -R * 0.4);
  k.box("metal", C.metal, 0.12, 2.6, 0.12, sx + 1.8, 0, -R * 0.4);
  k.box("metal", C.metal, 3.8, 0.12, 0.12, sx, 2.6, -R * 0.4);
  for (const x of [-0.9, 0.9]) {
    k.box("metal", C.metal, 0.03, 1.9, 0.03, sx + x, 0.7, -R * 0.4);
    k.box("wood", "#3aa0d8", 0.6, 0.08, 0.3, sx + x, 0.62, -R * 0.4);
  }
  // Seesaw and merry-go-round.
  k.box("metal", "#e0b43a", 3, 0.12, 0.3, -R * 0.5, 0.5, R * 0.4, 0);
  k.box("metal", C.metal, 0.3, 0.5, 0.3, -R * 0.5, 0, R * 0.4);
  k.cylinder("metal", "#3aa0d8", 1.1, 0.2, R * 0.5, 0.3, R * 0.4, 16);
}

function gym(k: Kit, s: number) {
  const R = Math.min(8, s * 0.8);
  k.box("fabric", "#4e6e5a", R * 2, 0.08, R * 1.4, 0, 0, 0);
  // A row of stations: pull-up bar, parallel bars, cross-trainer, bench.
  const sta = (x: number, z: number, i: number) => {
    if (i % 4 === 0) {
      k.box("metal", C.metal, 0.12, 2.4, 0.12, x - 0.8, 0, z);
      k.box("metal", C.metal, 0.12, 2.4, 0.12, x + 0.8, 0, z);
      k.box("metal", "#e0b43a", 1.7, 0.08, 0.08, x, 2.3, z);
    } else if (i % 4 === 1) {
      for (const dz of [-0.35, 0.35]) {
        k.box("metal", "#e0b43a", 2, 0.07, 0.07, x, 1.2, z + dz);
        k.box("metal", C.metal, 0.08, 1.2, 0.08, x - 0.9, 0, z + dz);
        k.box("metal", C.metal, 0.08, 1.2, 0.08, x + 0.9, 0, z + dz);
      }
    } else if (i % 4 === 2) {
      k.box("metal", C.metal, 0.16, 1.6, 0.16, x, 0, z);
      k.box("metal", "#e0b43a", 0.9, 0.08, 0.3, x, 1.6, z);
      k.box("metal", C.metal, 0.9, 0.1, 0.5, x, 0.3, z);
    } else {
      k.box("wood", C.wood, 0.5, 0.12, 1.6, x, 0.45, z);
      k.box("metal", C.metal, 0.4, 0.45, 0.1, x, 0, z - 0.6);
      k.box("metal", C.metal, 0.4, 0.45, 0.1, x, 0, z + 0.6);
    }
  };
  let i = 0;
  for (let x = -R + 1.6; x < R - 1; x += 3) for (const z of [-R * 0.35, R * 0.35]) sta(x, z, i++);
}

function pavilion(k: Kit, s: number) {
  const r = Math.min(5, s * 0.6);
  k.cylinder("stone", C.path, r + 0.8, 0.4, 0, 0, 0, 6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.cylinder("wood", C.wood, 0.18, 3, Math.cos(a) * r, 0.4, Math.sin(a) * r, 8);
    const b = a + Math.PI / 6;
    if (i % 3) k.box("wood", C.wood, r * 0.9, 0.45, 0.4, Math.cos(b) * r * 0.82, 0.4, Math.sin(b) * r * 0.82, -b + Math.PI / 2);
  }
  k.cylinder("roof", C.roof, r + 1.4, 2.2, 0, 3.4, 0, 6, 0.3);
  k.sphere("metal", "#d8a530", 0.3, 0, 5.8, 0);
}

function garden(k: Kit, s: number) {
  const R = Math.min(14, s * 0.85);
  // Jogging track: a ring of segments, a central fountain, flower beds.
  const n = 48;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    k.box("fabric", "#b8553f", (2 * Math.PI * R) / n + 0.1, 0.06, 1.6, Math.cos(a) * R, 0, Math.sin(a) * R, -a + Math.PI / 2);
  }
  k.cylinder("stone", C.marble, 2.2, 0.5, 0, 0, 0, 20);
  k.cylinder("glass", C.water, 1.9, 0.52, 0, 0.02, 0, 20);
  k.cylinder("stone", C.marble, 0.4, 1.6, 0, 0, 0, 10);
  k.cylinder("stone", C.marble, 0.9, 0.2, 0, 1.6, 0, 12);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const r = R * 0.55;
    k.cylinder("leaf", i % 2 ? "#d9526b" : "#e9b53b", 1.1, 0.35, Math.cos(a) * r, 0, Math.sin(a) * r, 12);
    k.sphere("leaf", C.leaf, 0.9, Math.cos(a + 0.5) * (R - 2.2), 0.9, Math.sin(a + 0.5) * (R - 2.2));
  }
}

const BUILD: Record<FacilityKind, (k: Kit, s: number) => void> = { temple, pool, playground, gym, pavilion, garden };
const ICON: Record<FacilityKind, string> = { temple: "landmark", pool: "waves", playground: "smile", gym: "dumbbell", pavilion: "tent", garden: "trees" };

/** Every facility of the society, modelled in code and merged per material. */
export function Facilities({ placed, labels, show }: { placed: PlacedFacility[]; labels: { demo: string | null }; show: boolean }) {
  const parts = useMemo(() => {
    const k = new Kit();
    for (const p of placed) {
      k.at(p.at[0], HEIGHTS.green, -p.at[1], p.rotation);
      BUILD[p.facility.kind](k, p.radius);
    }
    return k.build();
  }, [placed]);
  const materials = useMemo(() => kitMaterials(), []);
  useEffect(() => () => parts.forEach((g) => g.dispose()), [parts]);
  return (
    <>
      {[...parts.entries()].map(([key, geo]) => (
        <mesh key={key} geometry={geo} material={materials[key]} castShadow={key !== "glass"} receiveShadow />
      ))}
      {placed.map((p) => (
        <Html key={p.facility.id} position={[p.at[0], 12, -p.at[1]]} center zIndexRange={[20, 0]} style={{ pointerEvents: "none", opacity: show ? 1 : 0, transition: "opacity 200ms" }}>
          <div className="viewer-chip-wrap" data-scene-label={2}>
            <div className="viewer-chip whitespace-nowrap">
              <span className="viewer-chip-badge">
                <ContentIcon name={ICON[p.facility.kind]} className="size-3" />
              </span>
              {p.facility.name}
              {labels.demo && <span className="text-[0.65rem] font-semibold text-gold">{labels.demo}</span>}
            </div>
            <span className="viewer-chip-stem" aria-hidden />
          </div>
        </Html>
      ))}
    </>
  );
}

/**
 * Each road's width printed on the road itself, along it, at the middle of its
 * longest stretch. Shown once the camera is low enough to read it.
 */
export function RoadWidths({ site, text }: { site: Site3D; text: (widthM: number) => string }) {
  const group = useRef<THREE.Group>(null);
  const marks = useMemo(() => {
    const out: { key: string; at: V2; dir: V2; w: number; len: number }[] = [];
    [...site.internalRoads, ...site.approachRoads].forEach((r, i) => {
      let best: { at: V2; dir: V2; len: number } | null = null;
      for (let j = 0; j + 1 < r.line.length; j++) {
        const a = r.line[j], b = r.line[j + 1];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (!best || len > best.len) best = { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], dir: [(b[0] - a[0]) / len, (b[1] - a[1]) / len], len };
      }
      if (best && best.len > 25) out.push({ key: String(i), ...best, w: r.widthM });
    });
    return out;
  }, [site]);
  useFrame(({ camera }) => {
    if (group.current) group.current.visible = camera.position.y < 260;
  });
  return (
    <group ref={group}>
      {marks.map((m) => (
        <FlatText
          key={m.key}
          lines={[{ text: text(m.w), size: 110, weight: 700, color: "#f7f3ea" }]}
          at={m.at}
          up={[-m.dir[1], m.dir[0]]}
          width={Math.min(m.w * 0.9, 9)}
          y={HEIGHTS.marking + 0.04}
        />
      ))}
    </group>
  );
}
