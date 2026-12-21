/**
 * Detailed procedural models for the landmarks around a site: temple, school,
 * college, hospital, airport, railway station and expressway. Each draws into
 * a Kit whose frame is already placed at the landmark, with local +z towards
 * the site, and returns its height (for the tag above it).
 */
import type { PlaceKind } from "@/lib/data/types";
import type { Kit } from "./model-kit";

const SAND = "#dcae74", SAND_L = "#ebc690", SAND_D = "#c48d55", GOLD = "#d9a441", SAFFRON = "#f08a24";
const CREAM = "#f3ead9", TERRA = "#c0693f", WHITE = "#f7f6f2", GLASS = "#5b7f93", ASPHALT = "#50555e";
const LEAF = ["#6f9a4a", "#5d8a3e", "#7fa856"];

function tree(k: Kit, x: number, z: number, s = 1, i = 0) {
  k.cylinder("wood", "#7a5a3c", 0.35 * s, 3 * s, x, 0, z, 6);
  k.sphere("leaf", LEAF[i % LEAF.length], 2.6 * s, x, 4.2 * s, z);
}

function treeRow(k: Kit, x0: number, x1: number, z: number, step = 9) {
  let i = 0;
  for (let x = x0; x <= x1; x += step) tree(k, x, z, 0.9 + ((i * 37) % 5) * 0.06, i++);
}

function car(k: Kit, x: number, z: number, color: string, rotY = 0) {
  k.box("paint", color, 4.3, 1.0, 1.9, x, 0.35, z, rotY);
  k.box("glass", "#33414c", 2.4, 0.7, 1.7, x, 1.3, z, rotY);
}

// ---------------------------------------------------------------- temple

/** Nagara-style temple: stepped plinth, pillared mandapa with a pyramid roof, a tall curved shikhara with amalaka, kalash and flag. */
function temple(k: Kit) {
  k.box("stone", "#e8dcc6", 70, 0.2, 70, 0, 0, 0); // courtyard
  // Compound wall with a gateway at the front.
  for (const [w, d, x, z] of [[70, 0.8, 0, -35], [0.8, 70, -35, 0], [0.8, 70, 35, 0], [28, 0.8, -21, 35], [28, 0.8, 21, 35]] as const)
    k.box("stone", SAND_L, w, 2.4, d, x, 0, z);
  for (const x of [-7, 7]) k.box("stone", SAND_D, 2.2, 7, 2.2, x, 0, 35);
  k.box("stone", SAND, 16.4, 1.6, 2.6, 0, 7, 35);
  k.box("stone", GOLD, 3, 1.2, 0.6, 0, 8.6, 35);
  // Jagati: three stepped plinths and front steps.
  k.box("stone", SAND_D, 34, 1.2, 44, 0, 0, -2);
  k.box("stone", SAND, 30, 1.2, 40, 0, 1.2, -2);
  k.box("stone", SAND_L, 26, 1.0, 36, 0, 2.4, -2);
  for (let i = 0; i < 4; i++) k.box("stone", SAND_L, 8, 0.85 * (i + 1), 1.2, 0, 0, 20.6 - i * 1.2);
  const base = 3.4;
  // Mandapa: open hall on pillars with a stepped pyramid roof.
  const mz = 7;
  for (const x of [-6, -2, 2, 6]) for (const z of [-5, -1, 3, 7]) {
    if (Math.abs(x) < 6 && Math.abs(z - 1) < 6 && z !== 7 && z !== -5) continue;
    k.cylinder("stone", SAND_L, 0.45, 5, x, base, mz + z - 1, 8);
    k.box("stone", SAND_D, 1.3, 0.4, 1.3, x, base + 5, mz + z - 1);
  }
  k.box("stone", SAND, 15, 0.8, 15, 0, base + 5.4, mz);
  for (let i = 0; i < 5; i++) {
    const s = 14 - i * 2.6;
    k.box("stone", i % 2 ? SAND_L : SAND, s, 1.1, s, 0, base + 6.2 + i * 1.1, mz);
  }
  k.cylinder("stone", SAND_D, 1.1, 0.6, 0, base + 11.7, mz, 14);
  k.sphere("metal", GOLD, 0.6, 0, base + 12.6, mz);
  // Antarala and garbhagriha.
  k.box("stone", SAND, 7, 6, 4, 0, base, -1.5);
  const gz = -10;
  k.box("stone", SAND, 13, 7, 13, 0, base, gz);
  for (const x of [-6.6, 6.6]) k.box("stone", SAND_D, 0.4, 7, 13.2, x, base, gz);
  k.box("stone", SAND_D, 13.6, 0.6, 13.6, 0, base + 7, gz);
  // Shikhara: tapering square tiers, each with a band, curving in towards the top.
  let y = base + 7.6;
  const tiers = 11;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const s = 12.4 * (1 - 0.62 * Math.pow(t, 1.35));
    const h = 2.1;
    k.box("stone", i % 2 ? SAND_L : SAND, s, h, s, 0, y, gz);
    k.box("stone", SAND_D, s * 0.4, h, s + 0.5, 0, y, gz); // central ribs (rathas)
    k.box("stone", SAND_D, s + 0.5, h, s * 0.4, 0, y, gz);
    y += h;
  }
  // Amalaka, kalash and flag.
  k.cylinder("stone", SAND_D, 2.6, 1.1, 0, y, gz, 18);
  k.cylinder("stone", SAND_L, 1.6, 0.5, 0, y + 1.1, gz, 18);
  k.cylinder("metal", GOLD, 0.7, 1.2, 0, y + 1.6, gz, 12, 0.35);
  k.sphere("metal", GOLD, 0.55, 0, y + 3, gz);
  k.cylinder("metal", "#6b5a3c", 0.08, 6, 0.8, y + 1.6, gz, 6);
  k.box("fabric", SAFFRON, 0.06, 1.6, 2.8, 0.8, y + 5.6, gz + 1.4);
  // Deepstambha (lamp pillar) in front and trees in the courtyard.
  k.cylinder("stone", "#8d8478", 0.7, 9, 0, 0, 28, 8, 0.45);
  for (let i = 0; i < 6; i++) k.box("stone", "#8d8478", 2.2 - i * 0.2, 0.25, 0.4, 0, 1.6 + i * 1.3, 28);
  k.sphere("light", "#ffcf7a", 0.6, 0, 9.4, 28);
  tree(k, -26, 24, 1.3, 0); tree(k, 26, 24, 1.3, 1); tree(k, -26, -26, 1.4, 2); tree(k, 26, -26, 1.2, 0);
  tree(k, -27, 0, 1.1, 1); tree(k, 27, 0, 1.1, 2);
  return y + 8;
}

// ---------------------------------------------------------------- school / college

/** U-shaped school around a courtyard: verandahs on pillars, terracotta bands, gate arch, flag, playground and buses. */
function school(k: Kit, college: boolean) {
  const floors = college ? 3 : 2, fh = 3.6, H = floors * fh;
  k.box("stone", "#e2dace", 150, 0.2, 120, 0, 0, 0);
  // Wings: back and two sides, each with a corridor on pillars facing the courtyard.
  const wing = (x: number, z: number, w: number, d: number, faceZ: number, faceX: number) => {
    k.box("paint", CREAM, w, H, d, x, 0, z);
    for (let f = 0; f < floors; f++) {
      k.box("paint", TERRA, w + 0.3, 0.45, d + 0.3, x, f * fh + fh - 0.45, z); // floor bands
      // Rows of windows on the outer face.
      const n = Math.floor((faceX ? d : w) / 4);
      for (let i = 0; i < n; i++) {
        const t = -((faceX ? d : w) / 2) + 2 + i * 4;
        if (faceX) k.box("glass", GLASS, 0.1, 1.5, 2.2, x - faceX * (w / 2 + 0.05), f * fh + 1, z + t);
        else k.box("glass", GLASS, 2.2, 1.5, 0.1, x + t, f * fh + 1, z - faceZ * (d / 2 + 0.05));
      }
    }
    // Corridor with pillars towards the courtyard.
    const cw = 3;
    if (faceZ) {
      const cz = z + faceZ * (d / 2 + cw / 2);
      for (let f = 0; f < floors; f++) {
        k.box("stone", "#d9d0c2", w, 0.3, cw, x, f * fh + fh - 0.3, cz);
        k.box("paint", TERRA, w, 0.9, 0.2, x, f * fh + fh, cz + faceZ * cw / 2);
      }
      for (let t = -w / 2 + 1; t <= w / 2 - 1; t += 4.5) k.box("paint", WHITE, 0.5, H, 0.5, x + t, 0, cz + faceZ * (cw / 2 - 0.3));
    } else {
      const cx = x + faceX * (w / 2 + cw / 2);
      for (let f = 0; f < floors; f++) {
        k.box("stone", "#d9d0c2", cw, 0.3, d, cx, f * fh + fh - 0.3, z);
        k.box("paint", TERRA, 0.2, 0.9, d, cx + faceX * cw / 2, f * fh + fh, z);
      }
      for (let t = -d / 2 + 1; t <= d / 2 - 1; t += 4.5) k.box("paint", WHITE, 0.5, H, 0.5, cx + faceX * (cw / 2 - 0.3), 0, z + t);
    }
    k.box("paint", "#e8ddca", w + 0.6, 0.7, d + 0.6, x, H, z); // parapet
  };
  const W = college ? 80 : 64;
  wing(0, -30, W, 12, 1, 0);
  wing(-W / 2 + 6, -5, 12, 38, 0, 1);
  wing(W / 2 - 6, -5, 12, 38, 0, -1);
  // Entrance block with a tower and the name board.
  k.box("paint", TERRA, 12, H + 4, 6, 0, 0, -22);
  k.box("paint", CREAM, 8, 2.2, 0.2, 0, H + 0.8, -18.9);
  k.box("metal", "#3b3d40", 2, 2, 0.2, 0, H + 2.6, -18.9); // clock
  // Courtyard: assembly ground with a flag.
  k.box("stone", "#d2c8b6", 34, 0.15, 22, 0, 0.2, -6);
  k.cylinder("metal", "#cfcfcf", 0.12, 11, 0, 0, 4, 6);
  for (const [c, dy] of [["#f08a24", 0], ["#ffffff", -0.6], ["#2e8b3e", -1.2]] as const) k.box("fabric", c, 2.6, 0.6, 0.05, 1.4, 10.4 + dy, 4);
  // Front gate arch and boundary.
  for (const x of [-6, 6]) k.box("paint", TERRA, 1.4, 5, 1.4, x, 0, 34);
  k.box("paint", CREAM, 14, 1.4, 1.6, 0, 5, 34);
  for (const [w, d, x, z] of [[68, 0.4, -40, 34], [68, 0.4, 40, 34], [0.4, 120, -74, -26], [0.4, 120, 74, -26]] as const)
    k.box("paint", "#d8cdb8", w, 1.6, d, x, 0, z);
  // Playground: running track, football field with goals, basketball court.
  k.box("stone", "#c26a4a", 56, 0.15, 38, 44, 0.2, 10);
  k.box("leaf", "#7fa35a", 46, 0.2, 28, 44, 0.22, 10);
  k.box("paint", WHITE, 0.3, 0.05, 28, 44, 0.43, 10);
  for (const x of [22, 66]) {
    k.box("paint", WHITE, 0.2, 2.2, 0.2, x, 0.4, 7);
    k.box("paint", WHITE, 0.2, 2.2, 0.2, x, 0.4, 13);
    k.box("paint", WHITE, 0.2, 0.2, 6.2, x, 2.6, 10);
  }
  k.box("stone", "#7f8a96", 26, 0.15, 15, -46, 0.2, 14);
  for (const x of [-58, -34]) { k.box("metal", "#3b3d40", 0.25, 3.4, 0.25, x, 0, 14); k.box("paint", WHITE, 0.1, 1.1, 1.8, x + (x < -46 ? 0.3 : -0.3), 3.2, 14); }
  // School buses at the gate.
  for (const x of [-26, -16]) {
    k.box("paint", "#f2b51c", 3, 3, 11, x, 0.5, 26);
    k.box("glass", "#33414c", 3.05, 1, 9, x, 2, 26);
  }
  treeRow(k, -66, 66, 30, 11);
  treeRow(k, -66, -46, -50, 10);
  return H + 8;
}

// ---------------------------------------------------------------- hospital

/** Hospital: a white slab with blue glass, a lower OPD wing, drop-off canopy, red cross, rooftop helipad and ambulances. */
function hospital(k: Kit) {
  k.box("stone", "#e0dcd4", 110, 0.2, 90, 0, 0, 0);
  const fh = 3.6;
  const slab = (x: number, z: number, w: number, d: number, floors: number) => {
    for (let f = 0; f < floors; f++) {
      k.box("paint", WHITE, w, fh * 0.55, d, x, f * fh, z);
      k.box("glass", "#4f7fa0", w - 0.6, fh * 0.45, d - 0.6, x, f * fh + fh * 0.55, z);
    }
    for (let t = -w / 2 + 2; t < w / 2; t += 4) k.box("paint", WHITE, 0.4, floors * fh, 0.4, x + t, 0, z + d / 2 - 0.1);
    k.box("paint", "#e9ecef", w + 0.5, 0.8, d + 0.5, x, floors * fh, z);
    return floors * fh;
  };
  const H = slab(0, -14, 44, 20, 7);
  slab(-30, 10, 24, 22, 3);
  slab(26, 8, 20, 20, 4);
  // Red cross on the facade and roof sign.
  k.box("paint", "#d64545", 6, 1.6, 0.3, 0, H - 5, -3.8);
  k.box("paint", "#d64545", 1.6, 6, 0.3, 0, H - 7.2, -3.8);
  // Helipad.
  k.cylinder("stone", "#3d4248", 7, 0.4, 0, H + 0.8, -14, 24);
  k.cylinder("paint", "#f2c14e", 6.4, 0.05, 0, H + 1.2, -14, 24);
  k.cylinder("stone", "#3d4248", 6, 0.06, 0, H + 1.22, -14, 24);
  for (const x of [-1.6, 1.6]) k.box("paint", WHITE, 0.6, 0.05, 5, x, H + 1.3, -14);
  k.box("paint", WHITE, 3.2, 0.05, 0.6, 0, H + 1.3, -14);
  // Drop-off canopy and ambulances.
  k.box("paint", WHITE, 18, 0.6, 9, 0, 5, 1);
  for (const x of [-8, 8]) k.box("metal", "#c9ced3", 0.5, 5, 0.5, x, 0, 5);
  for (const [x, z] of [[-5, 12], [5, 13]] as const) {
    k.box("paint", WHITE, 2.4, 2.6, 6, x, 0.4, z);
    k.box("paint", "#d64545", 2.45, 0.4, 6.05, x, 1.6, z);
    k.box("light", "#4da3ff", 0.8, 0.3, 0.4, x, 3, z - 1.5);
  }
  for (let i = 0; i < 8; i++) car(k, -40 + i * 5.5, 32, ["#9aa4ad", "#e6e2da", "#3c4a5c", "#8a2c2c"][i % 4], Math.PI / 2);
  treeRow(k, -50, 50, 42, 10);
  return H + 10;
}

// ---------------------------------------------------------------- airport

function plane(k: Kit, x: number, z: number, rotY: number, livery = "#2f5fa7") {
  // Built along local x before turning by rotY, so place parts relative to (x, z).
  const c = Math.cos(rotY), s = Math.sin(rotY);
  const p = (dx: number, dz: number): [number, number] => [x + dx * c + dz * s, z - dx * s + dz * c];
  const part = (key: "paint" | "glass", color: string, w: number, h: number, d: number, dx: number, y: number, dz: number) => {
    const [px, pz] = p(dx, dz);
    k.box(key, color, w, h, d, px, y, pz, rotY);
  };
  part("paint", WHITE, 38, 4, 4, 0, 1.6, 0); // fuselage
  part("paint", WHITE, 4, 3, 3.2, 20.5, 2, 0); // nose
  part("glass", "#2b3640", 1.2, 0.8, 3.3, 21.6, 3.6, 0); // cockpit
  part("paint", livery, 38.2, 0.7, 4.1, 0, 2.6, 0); // cheat line
  part("paint", WHITE, 8, 0.5, 34, -1, 2.2, 0); // wings
  part("paint", "#9aa3ab", 3.6, 2, 2, 0.6, 0.6, 7); // engines
  part("paint", "#9aa3ab", 3.6, 2, 2, 0.6, 0.6, -7);
  part("paint", livery, 5, 7, 0.5, -17.5, 5, 0); // fin
  part("paint", WHITE, 4, 0.4, 12, -17.5, 4.6, 0); // tailplane
}

/** Airport: runway with markings, taxiway, apron with jets and jet bridges, a curved-roof terminal, control tower, hangars and parking. */
function airport(k: Kit) {
  const L = 900;
  // Runway along local x, set back from the site; taxiway between it and the apron.
  const rz = -120;
  k.box("stone", "#b9c29f", L + 140, 0.1, 160, 0, 0, rz + 10); // airside grass
  k.box("stone", ASPHALT, L, 0.3, 45, 0, 0.1, rz);
  for (let x = -L / 2 + 60; x < L / 2 - 60; x += 30) k.box("paint", WHITE, 15, 0.05, 0.9, x, 0.42, rz); // centreline
  for (const end of [-1, 1]) {
    for (let i = -5; i <= 5; i++) if (i) k.box("paint", WHITE, 30, 0.05, 1.8, end * (L / 2 - 25), 0.42, rz + i * 3.6); // threshold
    k.box("paint", WHITE, 22, 0.05, 6, end * (L / 2 - 120), 0.42, rz + 10); // touchdown marks
    k.box("paint", WHITE, 22, 0.05, 6, end * (L / 2 - 120), 0.42, rz - 10);
  }
  for (const s of [-1, 1]) k.box("paint", WHITE, L - 20, 0.05, 0.6, 0, 0.42, rz + s * 21); // edge lines
  const tz = rz + 60;
  k.box("stone", "#5a6069", L * 0.8, 0.3, 22, 0, 0.1, tz);
  for (let x = -L * 0.4; x < L * 0.4; x += 14) k.box("paint", "#f2c14e", 7, 0.05, 0.5, x, 0.42, tz);
  for (const x of [-260, 0, 260]) k.box("stone", "#5a6069", 22, 0.3, 50, x, 0.1, (rz + tz) / 2 + 4);
  // Apron and planes.
  const az = tz + 55;
  k.box("stone", "#8d939b", 420, 0.3, 80, 0, 0.1, az);
  for (const x of [-150, -90, -30, 30, 90, 150]) for (let i = 0; i < 6; i++) k.box("paint", "#f2c14e", 0.4, 0.05, 5, x, 0.42, az + 30 - i * 9);
  const liveries = ["#2f5fa7", "#c0392b", "#e67e22", "#1e8449", "#6c3483", "#2f5fa7"];
  [-150, -90, -30, 30, 90, 150].forEach((x, i) => plane(k, x, az + 6, -Math.PI / 2, liveries[i]));
  plane(k, -330, tz, 0, "#c0392b"); // taxiing
  plane(k, 300, rz, Math.PI, "#2f5fa7"); // on the runway
  // Terminal: long glazed hall with a wave roof, jet bridges to the apron.
  const tmz = az + 70;
  k.box("glass", "#6f93a8", 380, 14, 44, 0, 0, tmz);
  for (let x = -186; x <= 186; x += 12) k.box("metal", "#e9ecef", 0.6, 14, 0.6, x, 0, tmz - 22.2);
  const segs = 7;
  for (let i = 0; i < segs; i++) {
    const t = (i / (segs - 1)) * 2 - 1;
    k.box("paint", "#f4f4f2", 400, 1.2, 9, 0, 14 + 4 * (1 - t * t), tmz + t * 26, 0, -t * 0.32);
  }
  for (const x of [-150, -90, -30, 30, 90, 150]) {
    k.box("glass", "#b8c4cc", 3.4, 3.6, 30, x - 14, 4, tmz - 37);
    k.box("metal", "#9aa3ab", 1.2, 4, 1.2, x - 14, 0, tmz - 50);
  }
  // Kerb, car park, and the city-side forecourt.
  k.box("paint", WHITE, 300, 1, 14, 0, 7, tmz + 30);
  k.box("stone", ASPHALT, 380, 0.3, 16, 0, 0.1, tmz + 32);
  k.box("stone", "#6b7179", 260, 0.3, 60, 0, 0.1, tmz + 78);
  for (let i = 0; i < 40; i++) car(k, -120 + (i % 20) * 12.5, tmz + 62 + Math.floor(i / 20) * 26, ["#9aa4ad", "#e6e2da", "#3c4a5c", "#8a2c2c", "#f2f2f2"][i % 5], Math.PI / 2);
  // Air traffic control tower.
  const cx = 230, cz = tmz + 10;
  k.cylinder("paint", "#e9ecef", 4, 46, cx, 0, cz, 16, 3);
  k.cylinder("paint", "#d5dade", 8, 1.2, cx, 46, cz, 16);
  k.cylinder("glass", "#3f6b86", 7.5, 5, cx, 47.2, cz, 16, 8.3);
  k.cylinder("paint", "#e9ecef", 8.6, 1, cx, 52.2, cz, 16, 6);
  k.cylinder("metal", "#c0392b", 0.3, 6, cx, 53.2, cz, 6);
  // Hangars with curved (gable) roofs.
  for (const x of [-330, -260]) {
    k.box("paint", "#c9ced3", 56, 14, 44, x, 0, az + 10);
    k.gable("roof", "#aab2b9", 58, 7, 46, x, 14, az + 10);
  }
  treeRow(k, -200, 200, tmz + 118, 14);
  return 60;
}

// ---------------------------------------------------------------- railway station

/** Railway station: building with a clock tower, island platforms under canopies, tracks, a train and a foot overbridge. */
function station(k: Kit) {
  const L = 260;
  k.box("stone", "#8f8a82", L + 80, 0.25, 70, 0, 0, -25); // ballast
  const tracks = [-45, -33, -19, -7];
  for (const z of tracks) {
    for (const s of [-0.75, 0.75]) k.box("metal", "#5c5f63", L + 80, 0.25, 0.15, 0, 0.25, z + s);
    for (let x = -L / 2 - 40; x < L / 2 + 40; x += 3) k.box("wood", "#6f5a46", 0.4, 0.12, 2.6, x, 0.25, z);
  }
  // Platforms with canopies.
  for (const z of [-26, -1]) {
    k.box("stone", "#d8d2c6", L, 1.1, 8, 0, 0, z);
    k.box("paint", "#f2c14e", L, 0.05, 0.4, 0, 1.1, z - 3.7);
    for (let x = -L / 2 + 10; x < L / 2; x += 12) k.box("metal", "#2f5d73", 0.4, 5, 0.4, x, 1.1, z);
    k.box("roof", "#2f5d73", L - 20, 0.4, 9, 0, 6.1, z, 0, 0.06);
  }
  // A train on the outer track: locomotive and coaches.
  const tz = -45;
  k.box("paint", "#c0392b", 18, 4.2, 3.2, -95, 0.7, tz);
  k.box("glass", "#2b3640", 1, 1.2, 3.25, -86.5, 3, tz);
  for (let i = 0; i < 8; i++) {
    const x = -74 + i * 22;
    k.box("paint", "#2e5c9a", 21, 3.8, 3.1, x, 0.7, tz);
    k.box("paint", "#f2f2f2", 21.05, 0.5, 3.15, x, 2.1, tz);
    k.box("glass", "#33414c", 18, 0.9, 3.2, x, 2.7, tz);
  }
  // Foot overbridge across the tracks.
  k.box("paint", "#9aa3ab", 4, 3, 50, 60, 8, -24);
  for (const z of [-46, -26, -1, 12]) k.box("metal", "#6b7177", 0.6, 8, 0.6, 60, 0, z);
  // Station building with a clock tower, facing the site.
  const bz = 20;
  k.box("paint", "#e9d8bb", 120, 9, 18, 0, 0, bz);
  k.box("paint", "#b5543a", 122, 0.8, 19, 0, 9, bz);
  for (let x = -54; x <= 54; x += 6) k.box("glass", GLASS, 3, 3.4, 0.2, x, 2.5, bz + 9.05);
  k.box("paint", "#e9d8bb", 12, 22, 12, 0, 0, bz);
  k.gable("roof", "#b5543a", 13, 4, 13, 0, 22, bz);
  k.cylinder("paint", WHITE, 2.4, 0.3, 0, 16, bz + 6.1, 20);
  k.box("paint", "#b5543a", 40, 0.6, 8, 0, 5, bz + 13); // porch
  for (const x of [-18, 18]) k.box("paint", WHITE, 0.6, 5, 0.6, x, 0, bz + 16.5);
  k.box("stone", ASPHALT, 160, 0.2, 22, 0, 0, bz + 32);
  for (let i = 0; i < 12; i++) car(k, -60 + i * 10, bz + 28, ["#f2b51c", "#1d1d1d", "#e6e2da"][i % 3], Math.PI / 2);
  treeRow(k, -80, 80, bz + 46, 10);
  return 30;
}

// ---------------------------------------------------------------- expressway

/** Elevated expressway on piers crossing the view, with barriers, lane lines, light poles and traffic. */
function expressway(k: Kit) {
  const L = 2400, W = 28, y = 8;
  for (let x = -L / 2; x <= L / 2; x += 40) {
    k.box("stone", "#c9c4bb", 3, y, 3, x, 0, -6);
    k.box("stone", "#c9c4bb", 3, y, 3, x, 0, 6);
    k.box("stone", "#bdb7ad", 4, 1.2, W - 4, x, y - 1.2, 0);
  }
  k.box("stone", "#bdb7ad", L, 1.4, W, 0, y, 0);
  k.box("stone", ASPHALT, L, 0.15, W - 2, 0, y + 1.4, 0);
  k.box("stone", "#d5d0c6", L, 1.1, 1, 0, y + 1.4, 0); // median
  for (const s of [-1, 1]) k.box("stone", "#e7e3dc", L, 1.1, 0.5, 0, y + 1.4, s * (W / 2 - 0.25));
  for (const z of [-9.5, -5, 5, 9.5]) for (let x = -L / 2; x < L / 2; x += 18) k.box("paint", WHITE, 7, 0.05, 0.3, x, y + 1.56, z);
  for (let x = -L / 2; x <= L / 2; x += 60) {
    k.box("metal", "#8c939a", 0.3, 9, 0.3, x, y + 1.4, 0);
    k.box("metal", "#8c939a", 6, 0.2, 0.2, x, y + 10.2, 0);
  }
  const colors = ["#f2f2f2", "#2c3e50", "#c0392b", "#9aa4ad", "#f2b51c"];
  for (let i = 0; i < 34; i++) {
    const x = -L / 2 + 40 + ((i * 677) % (L - 80));
    const z = [-9.5, -5, 5, 9.5][i % 4] + (i % 2 ? 0.3 : -0.3);
    if (i % 7 === 0) k.box("paint", "#d35400", 12, 3.4, 2.5, x, y + 1.6, z); // truck
    else car(k, x, z, colors[i % colors.length]);
  }
  return y + 12;
}

/** Draws the detailed model for this kind, or returns null if the kind has none. */
export function landmark(k: Kit, kind: PlaceKind): number | null {
  switch (kind) {
    case "temple": return temple(k);
    case "school": return school(k, false);
    case "college": return school(k, true);
    case "hospital": return hospital(k);
    case "airport": return airport(k);
    case "station": return station(k);
    case "expressway": return expressway(k);
    default: return null;
  }
}

/** Kinds modelled on the horizon even when they are far away (the tag shows the real distance). */
export const HORIZON_KINDS: ReadonlySet<PlaceKind> = new Set(["airport", "station", "expressway"]);
