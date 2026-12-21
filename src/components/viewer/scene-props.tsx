"use client";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { PlotFacts, Site3D, Unit } from "@/lib/data/types";
import { foliageMaterial } from "./scene-materials";
import { HEIGHTS, at, mergeAll, plotFrame, toHorizon } from "./world-geometry";
import { Kit, kitMaterials } from "./model-kit";

/** Deterministic 0..1 from a position, so trees keep their look between renders. */
const rand = (x: number, y: number, k = 0) => {
  const s = Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453;
  return s - Math.floor(s);
};

const deg = THREE.MathUtils.degToRad;

/** Set instance matrices once, from a list of transforms. */
function useInstances(
  ref: React.RefObject<THREE.InstancedMesh | null>,
  items: { position: THREE.Vector3; rotation?: number; scale?: THREE.Vector3 | number; color?: THREE.Color }[],
) {
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new THREE.Object3D();
    items.forEach((it, i) => {
      o.position.copy(it.position);
      o.rotation.set(0, it.rotation ?? 0, 0);
      const s = it.scale ?? 1;
      if (typeof s === "number") o.scale.setScalar(s);
      else o.scale.copy(s);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      if (it.color) mesh.setColorAt(i, it.color);
    });
    mesh.count = items.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [ref, items]);
}

// ---------------------------------------------------------------- trees

type TreeKind = "round" | "tall" | "palm";

function treePrototypes() {
  const round = {
    trunk: new THREE.CylinderGeometry(0.16, 0.26, 3, 6).translate(0, 1.5, 0),
    crown: mergeAll([
      new THREE.IcosahedronGeometry(2.3, 1).scale(1, 0.85, 1).translate(0, 4.4, 0),
      new THREE.IcosahedronGeometry(1.5, 1).translate(1.1, 5.2, 0.4),
      new THREE.IcosahedronGeometry(1.3, 1).translate(-1.0, 5.0, -0.6),
    ])!,
  };
  const tall = {
    trunk: new THREE.CylinderGeometry(0.13, 0.2, 2.2, 6).translate(0, 1.1, 0),
    crown: new THREE.ConeGeometry(1.15, 7.5, 7).translate(0, 5.6, 0),
  };
  const fronds: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 8; k++) {
    const f = new THREE.BoxGeometry(3.4, 0.07, 0.55).translate(1.7, 0, 0);
    f.rotateZ(-deg(28 + (k % 2) * 10));
    f.rotateY((k / 8) * Math.PI * 2);
    fronds.push(f.translate(0, 7.1, 0));
  }
  fronds.push(new THREE.IcosahedronGeometry(0.45, 0).translate(0, 7.0, 0));
  const palm = {
    trunk: new THREE.CylinderGeometry(0.15, 0.24, 7.2, 6).translate(0, 3.6, 0),
    crown: mergeAll(fronds)!,
  };
  return { round, tall, palm };
}

const CROWN_COLORS: Record<TreeKind, string[]> = {
  round: ["#5d8a3f", "#6f9a48", "#4f7a3a", "#80a052"],
  tall: ["#3f6b3a", "#4b7a41"],
  palm: ["#6c9a44", "#7aa64c"],
};

export function Trees({ site, lite }: { site: Site3D; lite: boolean }) {
  const protos = useMemo(() => treePrototypes(), []);
  const trunkMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#6b5341", roughness: 0.9 }), []);
  const crownMat = useMemo(() => foliageMaterial("#ffffff", 0.16), []);
  const palmMat = useMemo(() => foliageMaterial("#ffffff", 0.3), []);

  const byKind = useMemo(() => {
    const out: Record<TreeKind, { position: THREE.Vector3; rotation: number; scale: number; color: THREE.Color }[]> = {
      round: [], tall: [], palm: [],
    };
    const entrance = site.internalRoads.find((r) => r.entrance)?.line;
    const nearEntrance = (x: number, y: number) => {
      if (!entrance) return false;
      const [a, b] = [entrance[0], entrance[entrance.length - 1]];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const t = THREE.MathUtils.clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1);
      return Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y) < 28;
    };
    const add = (x: number, y: number, kind?: TreeKind) => {
      const r = rand(x, y);
      const k: TreeKind = kind ?? (nearEntrance(x, y) ? "palm" : r < 0.32 ? "tall" : "round");
      const palette = CROWN_COLORS[k];
      out[k].push({
        position: at([x, y], HEIGHTS.green),
        rotation: rand(x, y, 1) * Math.PI * 2,
        scale: 0.75 + rand(x, y, 2) * 0.55,
        color: new THREE.Color(palette[Math.floor(rand(x, y, 3) * palette.length)]),
      });
    };
    site.trees.forEach(([x, y], i) => (!lite || i % 2 === 0) && add(x, y));
    // Tree lines along the outer roads give the landscape depth, like a real approach.
    // Roads run on to the horizon (see toHorizon); trees thin out with distance.
    for (const r of toHorizon(site))
      for (let i = 0; i + 1 < r.line.length; i++) {
        const [a, b] = [r.line[i], r.line[i + 1]];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < 1) continue;
        const n = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
        for (let s = 8; s < len; ) {
          const x = a[0] + ((b[0] - a[0]) * s) / len, y = a[1] + ((b[1] - a[1]) * s) / len;
          for (const side of [1, -1]) {
            const off = r.widthM / 2 + 4;
            add(x + n[0] * off * side, y + n[1] * off * side, "round");
          }
          const far = Math.hypot(x, y);
          s += (lite ? 2 : 1) * (far < 400 ? 18 : 45);
        }
      }
    // Scattered clumps in the farmland around the site (landscape only, not site data).
    let r = 0;
    for (const a of site.boundary) for (const p of a.outer) r = Math.max(r, Math.hypot(p[0], p[1]));
    const clumps = lite ? 14 : 34;
    for (let i = 0; i < clumps; i++) {
      const ang = rand(i, 1, 7) * Math.PI * 2, dist = r * (1.25 + rand(i, 2, 7) * 2.2);
      const cx = Math.cos(ang) * dist, cy = Math.sin(ang) * dist;
      const n = 3 + Math.floor(rand(i, 3, 7) * 6);
      for (let k = 0; k < n; k++) add(cx + (rand(i, k, 8) - 0.5) * 40, cy + (rand(i, k, 9) - 0.5) * 40, "round");
    }
    return out;
  }, [site, lite]);

  return (
    <>
      {(Object.keys(byKind) as TreeKind[]).map((k) => (
        <TreeKindMesh key={k} items={byKind[k]} proto={protos[k]} trunkMat={trunkMat} crownMat={k === "palm" ? palmMat : crownMat} />
      ))}
    </>
  );
}

function TreeKindMesh({
  items, proto, trunkMat, crownMat,
}: {
  items: { position: THREE.Vector3; rotation: number; scale: number; color: THREE.Color }[];
  proto: { trunk: THREE.BufferGeometry; crown: THREE.BufferGeometry };
  trunkMat: THREE.Material;
  crownMat: THREE.Material;
}) {
  const trunk = useRef<THREE.InstancedMesh>(null);
  const crown = useRef<THREE.InstancedMesh>(null);
  const plain = useMemo(() => items.map((it) => ({ position: it.position, rotation: it.rotation, scale: it.scale })), [items]);
  useInstances(trunk, plain);
  useInstances(crown, items);
  if (items.length === 0) return null;
  return (
    <>
      <instancedMesh ref={trunk} args={[proto.trunk, trunkMat, items.length]} castShadow />
      <instancedMesh ref={crown} args={[proto.crown, crownMat, items.length]} castShadow receiveShadow />
    </>
  );
}

// ---------------------------------------------------------------- street lights, benches

export function StreetLights({ site, lite }: { site: Site3D; lite: boolean }) {
  const pole = useRef<THREE.InstancedMesh>(null);
  const head = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(
    () => ({
      pole: mergeAll([
        new THREE.CylinderGeometry(0.07, 0.11, 7, 6).translate(0, 3.5, 0),
        new THREE.BoxGeometry(1.6, 0.07, 0.07).translate(0.8, 6.95, 0),
        new THREE.BoxGeometry(0.3, 0.5, 0.3).translate(0, 0.25, 0),
      ])!,
      head: new THREE.BoxGeometry(0.62, 0.12, 0.26).translate(1.5, 6.88, 0),
    }),
    [],
  );
  const items = useMemo(
    () => site.lights.filter((_, i) => !lite || i % 2 === 0).map((l) => ({ position: at(l.at, HEIGHTS.pad), rotation: deg(l.facing) })),
    [site, lite],
  );
  useInstances(pole, items);
  useInstances(head, items);
  return (
    <>
      <instancedMesh ref={pole} args={[geo.pole, undefined, items.length]} castShadow>
        <meshStandardMaterial color="#3b3a38" roughness={0.5} metalness={0.6} />
      </instancedMesh>
      <instancedMesh ref={head} args={[geo.head, undefined, items.length]}>
        <meshStandardMaterial color="#fff4dc" emissive="#ffd59a" emissiveIntensity={1.4} />
      </instancedMesh>
    </>
  );
}

export function Benches({ site }: { site: Site3D }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(
    () =>
      mergeAll([
        new THREE.BoxGeometry(1.8, 0.06, 0.45).translate(0, 0.45, 0),
        new THREE.BoxGeometry(1.8, 0.45, 0.06).translate(0, 0.72, -0.22),
        new THREE.BoxGeometry(0.08, 0.45, 0.4).translate(-0.8, 0.22, 0),
        new THREE.BoxGeometry(0.08, 0.45, 0.4).translate(0.8, 0.22, 0),
      ])!,
    [],
  );
  const items = useMemo(() => site.benches.map((b) => ({ position: at(b.at, HEIGHTS.green), rotation: deg(b.rotationDeg) })), [site]);
  useInstances(ref, items);
  return (
    <instancedMesh ref={ref} args={[geo, undefined, items.length]} castShadow>
      <meshStandardMaterial color="#9a6a42" roughness={0.6} />
    </instancedMesh>
  );
}

// ---------------------------------------------------------------- wall

export function BoundaryWall({ segments }: { segments: { x: number; z: number; angle: number; length: number }[] }) {
  const wall = useRef<THREE.InstancedMesh>(null);
  const cap = useRef<THREE.InstancedMesh>(null);
  const box = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const items = useMemo(
    () => segments.map((s) => ({ position: new THREE.Vector3(s.x, HEIGHTS.wall / 2, s.z), rotation: s.angle, scale: new THREE.Vector3(s.length + 0.23, HEIGHTS.wall, 0.23) })),
    [segments],
  );
  const caps = useMemo(
    () => items.map((it) => ({ ...it, position: it.position.clone().setY(HEIGHTS.wall + 0.05), scale: new THREE.Vector3(it.scale.x + 0.08, 0.1, 0.34) })),
    [items],
  );
  useInstances(wall, items);
  useInstances(cap, caps);
  return (
    <>
      <instancedMesh ref={wall} args={[box, undefined, items.length]} castShadow receiveShadow>
        <meshStandardMaterial color="#ece4d8" roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={cap} args={[box, undefined, caps.length]} castShadow>
        <meshStandardMaterial color="#c7b493" roughness={0.7} />
      </instancedMesh>
    </>
  );
}

// ---------------------------------------------------------------- gate

/** Text drawn on a canvas, used as a texture (no font files to download). */
function useTextTexture(text: string, fg: string, bg: string, w = 1024, h = 128) {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d")!;
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const family = getComputedStyle(document.body).fontFamily || "serif";
    g.font = `600 ${Math.round(h * 0.5)}px ${family}`;
    g.letterSpacing = `${Math.round(h * 0.08)}px`;
    g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(text, w / 2, h / 2 + 2);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [text, fg, bg, w, h]);
}

export function Gate({ gate, name }: { gate: NonNullable<Site3D["gate"]>; name: string }) {
  const sign = useTextTexture(name, "#2a1a14", "#e8906f");
  const span = gate.widthM + 2;
  const stone = <meshStandardMaterial color="#e6dac4" roughness={0.75} />;
  return (
    <group position={at(gate.at, 0)} rotation={[0, deg(gate.rotationDeg), 0]}>
      {[1, -1].map((s) => (
        <group key={s} position={[0, 0, s * (span / 2 + 0.9)]}>
          <mesh position={[0, 3.6, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.8, 7.2, 1.8]} />
            {stone}
          </mesh>
          <mesh position={[0, 7.4, 0]} castShadow>
            <boxGeometry args={[2.2, 0.4, 2.2]} />
            {stone}
          </mesh>
          <mesh position={[0, 6.2, 0]}>
            <boxGeometry args={[1.84, 0.16, 1.84]} />
            <meshStandardMaterial color="#c9a46a" metalness={1} roughness={0.35} />
          </mesh>
          <mesh position={[0, 1.4, s * 4.2]} castShadow receiveShadow>
            <boxGeometry args={[0.6, 2.8, 5.4]} />
            {stone}
          </mesh>
          <mesh position={[0, 7.75, 0]}>
            <sphereGeometry args={[0.32, 12, 8]} />
            <meshStandardMaterial color="#fff2d6" emissive="#ffcf8a" emissiveIntensity={1.2} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 7.9, 0]} castShadow>
        <boxGeometry args={[1.4, 1.1, span + 3.6]} />
        {stone}
      </mesh>
      {[1, -1].map((s) => (
        <mesh key={s} position={[s * 0.71, 7.9, 0]} rotation={[0, s * Math.PI / 2, 0]}>
          <planeGeometry args={[span * 0.8, span * 0.1]} />
          <meshStandardMaterial map={sign} metalness={0.4} roughness={0.45} />
        </mesh>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------- community centre

/** Clubhouse: glass ground floor, a cantilevered upper floor with timber louvres, a roof terrace. */
function clubhouse(w: number, d: number) {
  const k = new Kit();
  k.box("stone", "#d6cec1", w + 6, 0.5, d + 6, 1, 0, 0);
  // Ground floor: glass all round between stone end walls, with mullions.
  k.box("glass", "#5f7d8e", w - 1, 3.6, d - 0.6, 0, 0.5, 0);
  k.box("stone", "#e8e1d5", 0.8, 3.6, d, -w / 2 + 0.4, 0.5, 0);
  k.box("stone", "#e8e1d5", 0.8, 3.6, d, w / 2 - 0.4, 0.5, 0);
  for (let x = -w / 2 + 1.6; x < w / 2 - 1; x += 1.6) {
    k.box("metal", "#3a3a3c", 0.08, 3.6, 0.12, x, 0.5, d / 2 - 0.3);
    k.box("metal", "#3a3a3c", 0.08, 3.6, 0.12, x, 0.5, -d / 2 + 0.3);
  }
  // Upper floor overhangs the entrance; timber louvres across its face.
  const uy = 4.1;
  k.box("paint", "#f5f2ec", w + 4, 0.35, d + 1.5, 2, uy, 0);
  k.box("paint", "#f5f2ec", w + 4, 3.4, d + 1, 2, uy + 0.35, 0);
  k.box("glass", "#5f7d8e", w + 2, 2.4, 0.06, 2, uy + 0.8, d / 2 + 0.53);
  k.box("glass", "#5f7d8e", w + 2, 2.4, 0.06, 2, uy + 0.8, -d / 2 - 0.53);
  for (let x = -w / 2; x <= w / 2 + 4; x += 0.6) k.box("wood", "#8a5a36", 0.12, 3.2, 0.18, x, uy + 0.45, d / 2 + 0.75);
  // Roof: slab, parapet, pergola and planters.
  const ry = uy + 3.75;
  k.box("paint", "#e6e0d5", w + 4.4, 0.3, d + 1.9, 2, ry, 0);
  k.box("paint", "#f5f2ec", w + 4.4, 0.9, 0.15, 2, ry + 0.3, d / 2 + 0.88);
  for (let x = -w / 2 + 2; x < w / 2; x += 1.2) k.box("wood", "#8a5a36", 0.14, 0.16, d * 0.5, x, ry + 2.6, -d * 0.15);
  for (const x of [-w / 2 + 2, w / 2 - 2]) for (const z of [-d * 0.4, d * 0.1]) k.box("metal", "#3a3a3c", 0.12, 2.6, 0.12, x, ry + 0.3, z);
  for (let x = -w / 2 + 1; x < w / 2 + 3; x += 3) {
    k.box("stone", "#bfb5a6", 1.2, 0.6, 1.2, x, ry + 0.3, -d / 2);
    k.sphere("leaf", "#6f9a4a", 0.8, x, ry + 1.3, -d / 2);
  }
  // Entrance canopy on two columns.
  k.box("paint", "#f5f2ec", w * 0.4, 0.22, 4, -w * 0.15, 3.6, d / 2 + 2.6);
  k.cylinder("metal", "#3a3a3c", 0.12, 3.1, -w * 0.33, 0.5, d / 2 + 4.2);
  k.cylinder("metal", "#3a3a3c", 0.12, 3.1, w * 0.03, 0.5, d / 2 + 4.2);
  return k.build();
}

/** A small hatchback: body, cabin and wheels, nose to +x. */
function car(k: Kit, x: number, z: number, color: string, rotY = 0) {
  const r = (dx: number, dz: number) => [x + dx * Math.cos(rotY) + dz * Math.sin(rotY), z - dx * Math.sin(rotY) + dz * Math.cos(rotY)] as const;
  const [bx, bz] = r(0, 0);
  k.box("metal", color, 4.0, 0.75, 1.75, bx, 0.35, bz, rotY);
  const [gx, gz] = r(-0.2, 0);
  k.box("glass", "#33454f", 2.2, 0.6, 1.6, gx, 1.1, gz, rotY);
  for (const [dx, dz] of [[1.3, 0.8], [1.3, -0.8], [-1.3, 0.8], [-1.3, -0.8]]) {
    const [wx, wz] = r(dx, dz);
    k.cylinder("paint", "#1d1d1d", 0.33, 0.2, wx, 0.0, wz, 10);
  }
}

export function CommunityCentre({ c }: { c: NonNullable<Site3D["community"]> }) {
  const rot = deg(c.rotationDeg);
  const [w, d] = c.building.size;
  const [pw, pd] = c.parking.size;
  const bays = Math.floor(pw / 2.6);
  const materials = useMemo(() => kitMaterials(), []);
  const building = useMemo(() => clubhouse(w, d), [w, d]);
  // A few parked cars, the same every visit.
  const cars = useMemo(() => {
    const k = new Kit();
    const tones = ["#e9e9e6", "#2b2f36", "#9aa3ab", "#7a1f24", "#33507a"];
    for (let i = 0; i < bays; i++)
      for (const s of [-1, 1]) {
        if (rand(i, s, 3) < 0.45) continue;
        k.at(-pw / 2 + 1.3 + i * 2.6, 0, s * (pd / 2 - 2.5), Math.PI / 2);
        car(k, 0, 0, tones[Math.floor(rand(i, s, 4) * tones.length)]);
      }
    return k.build();
  }, [bays, pw, pd]);
  useEffect(() => () => [...building.values(), ...cars.values()].forEach((g) => g.dispose()), [building, cars]);
  return (
    <>
      <group position={at(c.building.centre, HEIGHTS.green)} rotation={[0, rot, 0]}>
        {[...building.entries()].map(([key, geo]) => (
          <mesh key={key} geometry={geo} material={materials[key]} castShadow={key !== "glass"} receiveShadow />
        ))}
      </group>
      <group position={at(c.parking.centre, HEIGHTS.green + 0.01)} rotation={[0, rot, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[pw, pd]} />
          <meshStandardMaterial color="#8b867e" roughness={0.9} />
        </mesh>
        {Array.from({ length: bays + 1 }, (_, i) =>
          [-1, 1].map((s) => (
            <mesh key={`${i}${s}`} position={[-pw / 2 + i * 2.6, 0.02, s * (pd / 2 - 2.5)]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.12, 5]} />
              <meshBasicMaterial color="#f3efe6" />
            </mesh>
          )),
        )}
        {[...cars.entries()].map(([key, geo]) => (
          <mesh key={key} geometry={geo} material={materials[key]} castShadow />
        ))}
      </group>
    </>
  );
}

// ---------------------------------------------------------------- sample villa


/**
 * A 2-storey sample villa that rises on the chosen plot. Size comes from the
 * plot's facts (width and depth); the front faces the plot's facing.
 */
/**
 * A designed sample villa that uses the whole plot (front, side and back
 * setbacks from the plot's own size): compound wall and gate, a driveway to a
 * car porch, lawn and trees in front, a pool deck behind, and a two-storey
 * home with a cantilevered upper floor, timber louvres, glass balcony and a
 * roof terrace. Local +z faces the road.
 */
function villaModel(W0: number, D0: number) {
  const k = new Kit();
  const c = { wall: "#f5f1ea", warm: "#ece3d4", stone: "#9c8f7e", frame: "#2e2e30", teak: "#8b5a35", lawn: "#7fae5a", pave: "#cfc6b8", deck: "#a77a52", water: "#4fa3c4", leaf: "#5f9442", trunk: "#6d4a2f" };
  const win = { frame: c.frame, sill: "#d9d2c6" };
  const G = 0.06; // ground level above the plot tile
  // Ground: lawn over the whole plot, paved drive and walk, deck and pool at the back.
  k.box("leaf", c.lawn, W0 - 0.3, 0.05, D0 - 0.3, 0, 0, 0);
  const front = Math.min(6, Math.max(4.5, D0 * 0.28));
  const back = Math.min(5, Math.max(2.5, D0 * 0.2));
  const W = Math.max(5, W0 - 2.2);
  const D = Math.max(6, D0 - front - back);
  const hz = D0 / 2 - front - D / 2; // house centre (z)
  const porchW = Math.min(3.2, W * 0.4);
  const px = W / 2 - porchW / 2; // porch along the right side
  k.box("stone", c.pave, porchW, 0.07, front + 2.5, px, G, D0 / 2 - (front + 2.5) / 2);
  k.box("stone", c.pave, 1.2, 0.07, front, -W * 0.15, G, D0 / 2 - front / 2);
  if (back > 3) {
    k.box("wood", c.deck, W, 0.12, back - 0.8, 0, G, -D0 / 2 + back / 2);
    k.box("glass", c.water, Math.min(W - 2, 6), 0.14, Math.max(1.4, back - 2.4), -0.6, G + 0.02, -D0 / 2 + back / 2);
  }
  // Compound wall on three sides, low front wall with pillars and a sliding gate.
  const wh = 1.5;
  k.box("paint", c.warm, 0.2, wh, D0 - 0.2, -W0 / 2 + 0.15, 0, 0);
  k.box("paint", c.warm, 0.2, wh, D0 - 0.2, W0 / 2 - 0.15, 0, 0);
  k.box("paint", c.warm, W0 - 0.2, wh, 0.2, 0, 0, -D0 / 2 + 0.15);
  const fz = D0 / 2 - 0.15;
  const gateL = px - porchW / 2 - 0.3, gateR = W0 / 2 - 0.3;
  const leftW = gateL - (-W0 / 2 + 0.25);
  k.box("paint", c.warm, leftW, 1.0, 0.22, -W0 / 2 + 0.25 + leftW / 2, 0, fz);
  k.box("stone", c.stone, leftW, 0.35, 0.24, -W0 / 2 + 0.25 + leftW / 2, 0, fz);
  for (const x of [-W0 / 2 + 0.3, gateL, gateR]) {
    k.box("stone", c.stone, 0.5, 1.7, 0.5, x, 0, fz);
    k.box("light", "#fff3dc", 0.3, 0.2, 0.3, x, 1.7, fz);
  }
  for (let x = gateL + 0.4; x < gateR - 0.3; x += 0.22) k.box("metal", c.frame, 0.05, 1.3, 0.05, x, 0.05, fz);
  k.box("metal", c.frame, gateR - gateL - 0.5, 0.08, 0.06, (gateL + gateR) / 2, 1.3, fz);
  // Trees and shrubs in the front lawn.
  const tree = (x: number, z: number, r: number) => {
    k.cylinder("wood", c.trunk, 0.14, 1.6, x, G, z, 8);
    k.sphere("leaf", c.leaf, r, x, 1.6 + r * 0.7, z);
  };
  tree(-W0 / 2 + 1.3, D0 / 2 - 1.6, 1.1);
  if (back > 3) tree(W0 / 2 - 1.2, -D0 / 2 + 1.2, 0.9);
  for (let z = D0 / 2 - 1; z > hz + D / 2 + 0.6; z -= 1.1) k.sphere("leaf", "#6b9e4b", 0.35, -W0 / 2 + 0.6, G + 0.3, z);
  // The home.
  const P = 0.45, F1 = 3.3, F2 = 3.2;
  const zf = hz + D / 2; // front face
  k.at(0, 0, 0);
  k.box("stone", "#d6cec1", W + 0.3, P, D + 0.3, 0, G, hz);
  const y1 = G + P;
  // Ground floor: stone-clad block on the left, glass living room, entry door.
  k.box("paint", c.wall, W - porchW, F1, D, -porchW / 2, y1, hz);
  k.box("stone", c.stone, 1.4, F1, 0.12, -W / 2 + 0.7, y1, zf + 0.06);
  k.box("glass", "#5c7a8c", W - porchW - 3.2, 2.5, 0.08, -porchW / 2 + 0.2, y1 + 0.2, zf + 0.04);
  for (let x = -W / 2 + 1.9; x < W / 2 - porchW - 0.6; x += 1.2) k.box("metal", c.frame, 0.06, 2.5, 0.1, x, y1 + 0.2, zf + 0.06);
  k.box("wood", c.teak, 1.1, 2.4, 0.1, W / 2 - porchW - 0.7, y1, zf + 0.05);
  // Car porch: back wall of the porch is the house; slab above is the upper floor.
  k.box("paint", c.wall, porchW, F1, D * 0.55, px, y1, hz - D * 0.225);
  car(k, px, zf - 1.6, "#2b2f36", Math.PI / 2);
  // Side windows.
  for (const z of [hz + D * 0.25, hz - D * 0.25]) {
    k.window(win, 1.5, 1.6, z, y1 + 0.9, W / 2, Math.PI / 2);
    k.window(win, 1.5, 1.6, -z, y1 + 0.9, W / 2, -Math.PI / 2);
  }
  // Upper floor: full width, cantilevered 1.4 m over the front, timber louvres on part of it.
  const y2 = y1 + F1;
  const cant = 1.4;
  k.box("paint", c.warm, W + 0.2, 0.3, D + cant, 0, y2, hz + cant / 2);
  k.box("paint", c.wall, W, F2, D - 1.2, 0, y2 + 0.3, hz - 0.6 + 0);
  k.box("paint", c.wall, W * 0.55, F2, cant + 1.2, W / 2 - W * 0.275, y2 + 0.3, zf + cant / 2 - 0.6);
  for (let x = W / 2 - W * 0.55 + 0.2; x < W / 2 - 0.1; x += 0.35) k.box("wood", c.teak, 0.12, F2 - 0.3, 0.16, x, y2 + 0.45, zf + cant + 0.02);
  // Balcony in front of the bedroom, glass rail.
  const bw = W * 0.45 - 0.2;
  k.window(win, bw - 0.8, 2.3, -W / 2 + bw / 2 + 0.1, y2 + 0.45, zf - 1.2);
  k.box("glass", "#a9c0cc", bw, 1.0, 0.05, -W / 2 + bw / 2 + 0.1, y2 + 0.3, zf + cant - 0.05);
  k.box("metal", c.frame, bw, 0.05, 0.08, -W / 2 + bw / 2 + 0.1, y2 + 1.3, zf + cant - 0.05);
  for (const z of [hz + D * 0.2, hz - D * 0.25]) {
    k.window(win, 1.4, 1.5, z, y2 + 1.0, W / 2, Math.PI / 2);
    k.window(win, 1.4, 1.5, -z, y2 + 1.0, W / 2, -Math.PI / 2);
  }
  // Roof: slab with a deep overhang, parapet, pergola terrace, solar and tank.
  const y3 = y2 + 0.3 + F2;
  k.box("paint", c.warm, W + 0.8, 0.35, D + cant + 0.4, 0, y3, hz + cant / 2);
  k.box("paint", c.wall, W + 0.8, 0.9, 0.15, 0, y3 + 0.35, zf + cant + 0.12);
  k.box("paint", c.wall, 2.6, 2.6, 2.6, W / 2 - 1.5, y3 + 0.35, hz - D / 2 + 1.6); // stair room
  for (let x = -W / 2 + 0.6; x < W / 2 - 3; x += 0.7) k.box("wood", c.teak, 0.12, 0.16, D * 0.45, x, y3 + 2.8, hz + D * 0.05);
  for (const x of [-W / 2 + 0.6, W / 2 - 3.2]) for (const z of [hz - D * 0.15, hz + D * 0.25]) k.box("metal", c.frame, 0.12, 2.45, 0.12, x, y3 + 0.35, z);
  k.cylinder("paint", "#2a2a2a", 0.55, 1.0, W / 2 - 1.5, y3 + 2.95, hz - D / 2 + 1.6, 14);
  k.sphere("leaf", c.leaf, 0.5, -W / 2 + 0.7, y3 + 0.8, zf + cant - 0.4);
  k.sphere("leaf", c.leaf, 0.5, W / 2 - 3.6, y3 + 0.8, zf + cant - 0.4);
  return k.build();
}

export function SampleVilla({ unit, facts, centre, reducedMotion }: { unit: Unit; facts: PlotFacts; centre: readonly number[]; reducedMotion: boolean }) {
  const group = useRef<THREE.Group>(null);
  const t0 = useRef<number | null>(null);
  // The plot's own rectangle, so the villa stays inside its outline.
  const frame = useMemo(() => plotFrame(unit, centre, facts.widthM)!, [unit, centre, facts.widthM]);
  const W0 = Math.min(facts.widthM, frame.front.len), D0 = Math.min(facts.depthM, frame.side.len);
  const parts = useMemo(() => villaModel(W0, D0), [W0, D0]);
  const materials = useMemo(() => kitMaterials(), []);
  useEffect(() => () => parts.forEach((g) => g.dispose()), [parts]);
  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    t0.current ??= clock.elapsedTime;
    const k = reducedMotion ? 1 : THREE.MathUtils.clamp((clock.elapsedTime - t0.current) / 1.4, 0, 1);
    const e = 1 - Math.pow(1 - k, 3);
    g.scale.set(1, Math.max(e, 0.001), 1);
  });
  return (
    <group position={at(frame.mid, HEIGHTS.plot)} rotation={[0, Math.atan2(frame.front.n[0], -frame.front.n[1]), 0]}>
      <group ref={group}>
        {[...parts.entries()].map(([key, geo]) => (
          <mesh key={key} geometry={geo} material={materials[key]} castShadow={key !== "glass" && key !== "leaf"} receiveShadow />
        ))}
      </group>
    </group>
  );
}
