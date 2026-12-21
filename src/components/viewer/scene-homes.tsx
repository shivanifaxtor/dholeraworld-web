"use client";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Unit } from "@/lib/data/types";
import { Kit, kitMaterials, type MaterialKey } from "./model-kit";
import { HEIGHTS, at, type HomeSlot } from "./world-geometry";

// Models are drawn at a nominal 7 m × 10 m footprint and scaled to each plot.
const NW = 7, ND = 10;
const C = {
  wall: "#f4f0e9",
  wallWarm: "#efe6d8",
  plinth: "#cdc4b6",
  trim: "#e4ddd2",
  frame: "#2e2e30",
  sill: "#d9d2c6",
  timber: "#8a5a36",
  door: "#6d4529",
  tank: "#2a2a2a",
  solar: "#1e3554",
  tile: "#b4563a",
};
const win = { frame: C.frame, sill: C.sill };

/** Flat-roof modern home: terrace, timber cladding, glass rail, water tank and solar panel. */
function modernHome() {
  const k = new Kit();
  const P = 0.45, G = 3.1, F = 3.0;
  k.box("stone", C.plinth, NW + 0.4, P, ND + 0.4, 0, 0, 0);
  k.box("paint", C.wall, NW, G, ND, 0, P, 0);
  // Ground floor front: big glazing, door, canopy.
  k.window(win, 3.2, 2.2, 1.3, P + 0.35, ND / 2);
  k.box("wood", C.door, 1.1, 2.3, 0.08, -2.2, P, ND / 2 + 0.04);
  k.box("paint", C.trim, 2.2, 0.14, 1.3, -2.2, P + 2.65, ND / 2 + 0.65);
  // Side windows.
  for (const z of [2, -2.2]) {
    k.window(win, 1.4, 1.5, z, P + 0.9, NW / 2, Math.PI / 2);
    k.window(win, 1.4, 1.5, -z, P + 0.9, NW / 2, -Math.PI / 2);
  }
  // First floor, set back 2 m: the ground floor roof in front is a terrace.
  const fz = -1, fd = ND - 2;
  k.box("paint", C.wall, NW, 0.2, ND, 0, P + G, 0); // floor slab
  k.box("paint", C.wallWarm, NW, F, fd, 0, P + G + 0.2, fz);
  k.box("wood", C.timber, 2.4, F, 0.1, -2.1, P + G + 0.2, fz + fd / 2 + 0.05);
  k.window(win, 3.4, 2.1, 1.3, P + G + 0.5, fz + fd / 2);
  for (const z of [1.5, -2.5]) {
    k.window(win, 1.3, 1.4, z, P + G + 0.9, NW / 2, Math.PI / 2);
    k.window(win, 1.3, 1.4, -z, P + G + 0.9, NW / 2, -Math.PI / 2);
  }
  // Terrace glass rail with a metal top bar, and a pergola.
  k.box("glass", "#9fb7c4", NW - 0.2, 1.0, 0.05, 0, P + G + 0.2, ND / 2 - 0.08);
  k.box("metal", C.frame, NW - 0.2, 0.06, 0.08, 0, P + G + 1.2, ND / 2 - 0.08);
  for (let i = 0; i < 7; i++) k.box("wood", C.timber, 0.12, 0.14, 2.0, -3 + i, P + G + F + 0.05, ND / 2 - 1);
  // Roof: slab, parapet, water tank, solar panel.
  const ry = P + G + 0.2 + F;
  k.box("paint", C.trim, NW + 0.3, 0.25, fd + 0.3, 0, ry, fz);
  k.box("paint", C.wall, NW + 0.3, 0.5, 0.15, 0, ry + 0.25, fz + fd / 2 + 0.08);
  k.cylinder("paint", C.tank, 0.6, 1.1, -2.2, ry + 0.25, fz - 2.4, 14);
  k.box("metal", C.solar, 2.6, 0.06, 1.6, 1.4, ry + 0.75, fz - 2.2, 0, -0.35);
  k.box("metal", "#9a9a9a", 2.4, 0.5, 0.06, 1.4, ry + 0.25, fz - 2.8);
  return k.build();
}

/** Two-storey home with a tiled gable roof, a portico and a front balcony. */
function gableHome() {
  const k = new Kit();
  const P = 0.45, G = 3.0, F = 2.8;
  k.box("stone", C.plinth, NW + 0.4, P, ND + 0.4, 0, 0, 0);
  k.box("paint", C.wallWarm, NW, G, ND, 0, P, 0);
  k.box("paint", C.trim, NW + 0.1, 0.2, ND + 0.1, 0, P + G, 0);
  k.box("paint", C.wall, NW, F, ND, 0, P + G + 0.2, 0);
  // Portico: two columns and a slab over the door.
  k.box("wood", C.door, 1.2, 2.3, 0.08, 0, P, ND / 2 + 0.04);
  k.cylinder("paint", C.wall, 0.16, 2.6, -1.1, P, ND / 2 + 1.2);
  k.cylinder("paint", C.wall, 0.16, 2.6, 1.1, P, ND / 2 + 1.2);
  k.box("paint", C.trim, 2.8, 0.18, 1.6, 0, P + 2.6, ND / 2 + 0.7);
  k.window(win, 1.5, 1.6, -2.3, P + 0.8, ND / 2);
  k.window(win, 1.5, 1.6, 2.3, P + 0.8, ND / 2);
  // First floor: balcony with a metal rail, two windows.
  k.box("paint", C.trim, 3.2, 0.16, 1.2, 0, P + G + 0.2, ND / 2 + 0.6);
  k.box("metal", C.frame, 3.2, 0.06, 0.06, 0, P + G + 1.2, ND / 2 + 1.17);
  for (let i = 0; i <= 8; i++) k.box("metal", C.frame, 0.04, 1.0, 0.04, -1.6 + i * 0.4, P + G + 0.36, ND / 2 + 1.17);
  k.window(win, 1.8, 2.2, 0, P + G + 0.25, ND / 2);
  k.window(win, 1.2, 1.4, -2.5, P + G + 0.9, ND / 2);
  k.window(win, 1.2, 1.4, 2.5, P + G + 0.9, ND / 2);
  for (const z of [2.5, -2.5]) {
    k.window(win, 1.3, 1.5, z, P + 0.8, NW / 2, Math.PI / 2);
    k.window(win, 1.3, 1.5, -z, P + 0.8, NW / 2, -Math.PI / 2);
    k.window(win, 1.3, 1.4, z, P + G + 0.9, NW / 2, Math.PI / 2);
    k.window(win, 1.3, 1.4, -z, P + G + 0.9, NW / 2, -Math.PI / 2);
  }
  // Tiled gable roof, ridge front to back, with fascia and a small water tank.
  const ry = P + G + 0.2 + F;
  k.gable("roof", C.tile, NW + 0.9, 2.3, ND + 0.8, 0, ry, 0);
  k.box("paint", C.trim, NW + 0.9, 0.12, 0.12, 0, ry - 0.06, ND / 2 + 0.4);
  k.cylinder("paint", C.tank, 0.5, 0.9, 2.6, ry, -ND / 2 + 0.9, 14);
  return k.build();
}

/** Single-storey home: flat roof with parapet, a verandah on two columns, water tank and solar panel. */
function bungalow() {
  const k = new Kit();
  const P = 0.45, G = 3.2;
  k.box("stone", C.plinth, NW + 0.4, P, ND + 0.4, 0, 0, 0);
  k.box("paint", C.wallWarm, NW, G, ND - 2, 0, P, -1);
  // Verandah across the front under the roof slab.
  k.box("stone", C.trim, NW, 0.1, 2, 0, P, ND / 2 - 1);
  for (const x of [-NW / 2 + 0.4, NW / 2 - 0.4]) k.cylinder("paint", C.wall, 0.16, G, x, P, ND / 2 - 0.3);
  k.box("wood", C.door, 1.1, 2.3, 0.08, -1.4, P, ND / 2 - 2 + 0.04);
  k.window(win, 2.4, 1.6, 1.6, P + 0.8, ND / 2 - 2);
  for (const z of [1.2, -2.8]) {
    k.window(win, 1.4, 1.5, z, P + 0.8, NW / 2, Math.PI / 2);
    k.window(win, 1.4, 1.5, -z, P + 0.8, NW / 2, -Math.PI / 2);
  }
  // Roof slab with a band, parapet, tank, solar.
  const ry = P + G;
  k.box("paint", C.trim, NW + 0.5, 0.3, ND + 0.4, 0, ry, 0);
  k.box("wood", C.timber, NW + 0.52, 0.12, 0.05, 0, ry + 0.1, ND / 2 + 0.2);
  for (const [w, d, x, z] of [[NW + 0.5, 0.15, 0, ND / 2 + 0.12], [NW + 0.5, 0.15, 0, -ND / 2 - 0.12], [0.15, ND + 0.4, NW / 2 + 0.17, 0], [0.15, ND + 0.4, -NW / 2 - 0.17, 0]] as const)
    k.box("paint", C.wall, w, 0.7, d, x, ry + 0.3, z);
  k.cylinder("paint", C.tank, 0.55, 1.0, -2.2, ry + 0.3, -3.2, 14);
  k.box("metal", C.solar, 2.4, 0.06, 1.5, 1.4, ry + 0.8, -2.8, 0, -0.35);
  k.box("metal", "#9a9a9a", 2.2, 0.5, 0.06, 1.4, ry + 0.3, -3.4);
  return k.build();
}

const CONCRETE = "#b9b4ab", BRICK = "#b5654a", SCAFF = "#8a8f96", SAND = "#d9c49a", SHADE = "#2f6b4f";

/**
 * A home under construction, `levels` storeys framed: footing, RCC columns and
 * slabs, brick infill rising on the lower floor, scaffolding on the front,
 * starter bars on top, a sand heap and a brick stack in the yard, and a green
 * safety net on one side.
 */
function construction(levels: number) {
  const k = new Kit();
  const P = 0.45, H = 3.1;
  k.box("stone", CONCRETE, NW + 0.4, P, ND + 0.4, 0, 0, 0);
  const xs = [-NW / 2 + 0.15, 0, NW / 2 - 0.15], zs = [-ND / 2 + 0.15, -ND / 6, ND / 6, ND / 2 - 0.15];
  for (let l = 0; l < levels; l++) {
    const y = P + l * H;
    for (const x of xs) for (const z of zs) k.box("stone", CONCRETE, 0.3, H - 0.2, 0.3, x, y, z);
    k.box("stone", "#c7c2b9", NW + 0.2, 0.2, ND + 0.2, 0, y + H - 0.2, 0); // slab
    // Brick infill: full on the ground floor's back and sides, half-way up at the front.
    if (l === 0) {
      k.box("paint", BRICK, NW - 0.3, H - 0.2, 0.2, 0, y, -ND / 2 + 0.15);
      k.box("paint", BRICK, 0.2, H - 0.2, ND - 0.3, -NW / 2 + 0.15, y, 0);
      k.box("paint", BRICK, 0.2, (H - 0.2) * 0.6, ND - 0.3, NW / 2 - 0.15, y, 0);
      k.box("paint", BRICK, NW * 0.45, (H - 0.2) * 0.4, 0.2, -NW * 0.25, y, ND / 2 - 0.15);
    }
  }
  // Starter bars poking out of the top slab, ready for the next floor.
  const top = P + levels * H;
  for (const x of xs) for (const z of zs) for (const dx of [-0.08, 0.08]) k.box("metal", "#5a4a3c", 0.03, 0.9, 0.03, x + dx, top, z);
  // Scaffolding across the front: standards, ledgers and planks per lift.
  const sz = ND / 2 + 1.0;
  for (let x = -NW / 2; x <= NW / 2 + 0.01; x += NW / 3) {
    k.box("metal", SCAFF, 0.06, top + 1, 0.06, x, 0, sz);
    k.box("metal", SCAFF, 0.06, top + 1, 0.06, x, 0, sz + 0.9);
  }
  for (let y = 1.6; y < top + 0.5; y += 1.6) {
    k.box("metal", SCAFF, NW + 0.1, 0.05, 0.05, 0, y, sz);
    k.box("metal", SCAFF, NW + 0.1, 0.05, 0.05, 0, y, sz + 0.9);
    k.box("wood", "#a07a4a", NW, 0.05, 0.85, 0, y - 0.05, sz + 0.45);
  }
  // Green safety net on the upper lift at the back corner only, so the frame stays visible.
  k.box("fabric", SHADE, 0.04, Math.min(2.4, top * 0.5), ND * 0.4, NW / 2 + 0.45, top - Math.min(2.4, top * 0.5) + 0.4, -ND * 0.3);
  // Yard: sand heap, brick stacks, a cement mixer.
  k.cylinder("stone", SAND, 1.3, 0.9, -NW / 2 + 1.4, 0, ND / 2 + 3.2, 10, 0.15);
  k.box("paint", BRICK, 1.2, 0.7, 0.9, NW / 2 - 1.2, 0, ND / 2 + 3.0);
  k.box("paint", BRICK, 1.2, 0.7, 0.9, NW / 2 - 1.2, 0.7, ND / 2 + 3.0);
  k.cylinder("metal", "#e09a2c", 0.45, 0.9, 0.3, 0.4, ND / 2 + 3.4, 12, 0.3);
  return k.build();
}

/** Front boundary wall with pillars and a metal gate, across a unit-wide plot front (scaled per plot). */
function frontWall() {
  const k = new Kit();
  k.box("paint", C.wallWarm, 0.36, 1.1, 0.2, -0.32, 0, 0);
  k.box("paint", C.wallWarm, 0.36, 1.1, 0.2, 0.32, 0, 0);
  for (const x of [-0.5, -0.14, 0.14, 0.5]) k.box("stone", C.plinth, 0.04, 1.4, 0.32, x, 0, 0);
  k.box("metal", C.frame, 0.26, 1.2, 0.05, 0, 0.05, 0);
  return k.build();
}

type Variant = { parts: Map<MaterialKey, THREE.BufferGeometry> };

/** Instanced draw of one variant's materials with shared matrices. */
function VariantMeshes({ variant, matrices, materials, shadows = true }: { variant: Variant; matrices: THREE.Matrix4[]; materials: Record<MaterialKey, THREE.Material>; shadows?: boolean }) {
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const entries = [...variant.parts.entries()];
  useLayoutEffect(() => {
    for (const m of refs.current) {
      if (!m) continue;
      matrices.forEach((mx, i) => m.setMatrixAt(i, mx));
      m.count = matrices.length;
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, [matrices]);
  return (
    <>
      {entries.map(([key, geo], i) => (
        <instancedMesh
          key={key}
          ref={(m) => {
            refs.current[i] = m;
          }}
          args={[geo, materials[key], Math.max(1, matrices.length)]}
          castShadow={shadows && key !== "glass"}
          receiveShadow
        />
      ))}
    </>
  );
}

/**
 * Homes on every booked plot, so a buyer sees at a glance which plots are
 * taken: two house designs, picked per plot, turned to the plot's facing and
 * sized to it, each with a front wall and gate. The plot's own sample villa
 * (if shown) replaces its home.
 */
export type Home = { unitId: string; floors: number; stage: "built" | "under-construction" };

// TODO(DEMO-REPLACE): houses on booked plots and the sample villa are illustrative, not real buildings.
export function BookedHomes({ units, homes, slots, hideId }: { units: Unit[]; homes: Home[]; slots: Map<string, HomeSlot>; hideId: string | null }) {
  // 0, 1: two-storey designs; 2: single storey; 3, 4: one or two levels framed.
  const variants = useMemo(
    () => [{ parts: modernHome() }, { parts: gableHome() }, { parts: bungalow() }, { parts: construction(1) }, { parts: construction(2) }],
    [],
  );
  const wall = useMemo(() => ({ parts: frontWall() }), []);
  const materials = useMemo(() => kitMaterials(), []);
  useEffect(
    () => () => {
      for (const v of [...variants, wall]) v.parts.forEach((g) => g.dispose());
      Object.values(materials).forEach((m) => m.dispose());
    },
    [variants, wall, materials],
  );

  const placed = useMemo(() => {
    const out: THREE.Matrix4[][] = variants.map(() => []);
    const walls: THREE.Matrix4[] = [];
    const o = new THREE.Object3D();
    const byId = new Map(units.map((u) => [u.id, u]));
    for (const h of homes) {
      const u = byId.get(h.unitId);
      const slot = slots.get(h.unitId);
      // Homes stand only on booked plots, inside their own outline.
      if (!u || u.status !== "Sold" || !slot || u.id === hideId) continue;
      o.rotation.set(0, slot.rotY, 0);
      o.position.copy(at(slot.house, HEIGHTS.plot));
      o.scale.set(slot.W / NW, 1, slot.D / ND);
      o.updateMatrix();
      const variant = h.stage === "under-construction" ? (h.floors >= 2 ? 4 : 3) : h.floors <= 1 ? 2 : u.number % 2;
      out[variant].push(o.matrix.clone());
      if (h.stage === "built" && slot.wall) {
        o.position.copy(at(slot.wall.at, HEIGHTS.plot));
        o.scale.set(slot.wall.width, 1, 1);
        o.updateMatrix();
        walls.push(o.matrix.clone());
      }
    }
    return { homes: out, walls };
  }, [units, homes, slots, hideId, variants]);

  return (
    <>
      {variants.map((v, i) => (
        <VariantMeshes key={i} variant={v} matrices={placed.homes[i]} materials={materials} />
      ))}
      <VariantMeshes variant={wall} matrices={placed.walls} materials={materials} shadows={false} />
    </>
  );
}
