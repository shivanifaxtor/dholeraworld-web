import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * A small kit for architectural-model geometry built in code: boxes, gables
 * and cylinders, each tinted per vertex and grouped by material, so a whole
 * building (or a whole neighbourhood) is one mesh per material.
 */
export type MaterialKey = "paint" | "glass" | "wood" | "metal" | "roof" | "stone" | "fabric" | "leaf" | "light";

type Part = { key: MaterialKey; geo: THREE.BufferGeometry };

export class Kit {
  private parts: Part[] = [];
  /** Transform applied to every part added from now on (e.g. a building's place and turn). */
  private frame = new THREE.Matrix4();

  at(x: number, y: number, z: number, rotY = 0) {
    this.frame = new THREE.Matrix4().makeRotationY(rotY).setPosition(x, y, z);
    return this;
  }

  private add(key: MaterialKey, geo: THREE.BufferGeometry, color: string) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(this.frame);
    g.deleteAttribute("uv");
    const c = new THREE.Color(color);
    const n = g.getAttribute("position").count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.parts.push({ key, geo: g });
  }

  /** Box of size w × h × d whose bottom centre sits at (x, y, z), turned rotY about its centre. */
  box(key: MaterialKey, color: string, w: number, h: number, d: number, x: number, y: number, z: number, rotY = 0, rotX = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rotX) g.rotateX(rotX);
    if (rotY) g.rotateY(rotY);
    this.add(key, g.translate(x, y + h / 2, z), color);
    return this;
  }

  /** Gable roof: a triangular prism, ridge along z, base w wide at height y. */
  gable(key: MaterialKey, color: string, w: number, h: number, d: number, x: number, y: number, z: number) {
    const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(x, y, z - d / 2);
    this.add(key, g, color);
    return this;
  }

  cylinder(key: MaterialKey, color: string, r: number, h: number, x: number, y: number, z: number, segments = 12, rTop = r) {
    this.add(key, new THREE.CylinderGeometry(rTop, r, h, segments).translate(x, y + h / 2, z), color);
    return this;
  }

  sphere(key: MaterialKey, color: string, r: number, x: number, y: number, z: number) {
    this.add(key, new THREE.IcosahedronGeometry(r, 1).translate(x, y, z), color);
    return this;
  }

  /** A window: frame, glass and sill on a wall facing +z (local), centred at x, bottom at y. */
  window(color: { frame: string; sill: string }, w: number, h: number, x: number, y: number, z: number, rotY = 0) {
    const m = new THREE.Matrix4().makeRotationY(rotY);
    const p = (dx: number, dz: number) => new THREE.Vector3(dx, 0, dz).applyMatrix4(m);
    const a = p(x, z);
    this.box("metal", color.frame, w + 0.16, h + 0.16, 0.08, a.x, y - 0.08, a.z, rotY);
    const g = p(x, z + 0.03);
    this.box("glass", "#5c7a8c", w, h, 0.06, g.x, y, g.z, rotY);
    const s = p(x, z + 0.1);
    this.box("stone", color.sill, w + 0.3, 0.08, 0.22, s.x, y - 0.1, s.z, rotY);
    return this;
  }

  /** Merged geometry per material. */
  build(): Map<MaterialKey, THREE.BufferGeometry> {
    const out = new Map<MaterialKey, THREE.BufferGeometry>();
    const byKey = new Map<MaterialKey, THREE.BufferGeometry[]>();
    for (const p of this.parts) byKey.set(p.key, [...(byKey.get(p.key) ?? []), p.geo]);
    for (const [k, list] of byKey) {
      const merged = mergeGeometries(list, false);
      if (merged) out.set(k, merged);
      list.forEach((g) => g.dispose());
    }
    this.parts = [];
    return out;
  }
}

/** Shared materials for kit geometry; colours come from the vertices. */
export function kitMaterials(): Record<MaterialKey, THREE.Material> {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  return {
    paint: std({ roughness: 0.85 }),
    stone: std({ roughness: 0.7 }),
    wood: std({ roughness: 0.6 }),
    metal: std({ roughness: 0.35, metalness: 0.6 }),
    roof: std({ roughness: 0.75 }),
    fabric: std({ roughness: 0.95 }),
    leaf: std({ roughness: 0.8 }),
    glass: std({ roughness: 0.05, metalness: 0.2, envMapIntensity: 1.6 }),
    light: new THREE.MeshStandardMaterial({ vertexColors: true, emissive: new THREE.Color("#fff1d6"), emissiveIntensity: 1.2, toneMapped: false }),
  };
}
