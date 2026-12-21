/**
 * Demo society data for the 3D scene: facilities placed on the greens, and
 * homes only on plots that are really booked. A data edit that breaks either
 * fails here first.
 */
import { describe, expect, it } from "vitest";
import { applyDemoStatuses, loadDemoInventory } from "@/lib/data/demo";
import { createJsonSource } from "@/lib/data/sources/json";
import { placeFacilities } from "@/components/viewer/scene-facilities";
import { homeSlot, toHorizon } from "@/components/viewer/world-geometry";
import { clearBearing } from "@/components/viewer/scene-surroundings";

const source = createJsonSource({ sendEnquiry: async () => ({ ok: true, reference: "test" }) });

describe("society facilities", async () => {
  const site = (await source.getSite3D("dwc-2"))!;
  const inventory = (await loadDemoInventory("dwc-2"))!;

  it("places every sample facility on its own green, clear of the community centre", () => {
    const placed = placeFacilities(site, inventory.facilities);
    expect(placed).toHaveLength(inventory.facilities.length);
    const c = site.community!.building;
    for (const p of placed) {
      expect(p.radius).toBeGreaterThan(4);
      const inside = Math.abs(p.at[0] - c.centre[0]) < c.size[0] / 2 && Math.abs(p.at[1] - c.centre[1]) < c.size[1] / 2;
      expect(inside).toBe(false);
    }
    expect(new Set(placed.map((p) => p.at.join())).size).toBe(placed.length);
  });
});

describe("homes on booked plots", async () => {
  const inventory = (await loadDemoInventory("dwc-2"))!;
  const units = applyDemoStatuses(await source.getUnits("dwc-2"), inventory).units;
  const byId = new Map(units.map((u) => [u.id, u]));

  it("builds only on booked plots, each plot once", () => {
    for (const b of inventory.buildings) expect(byId.get(b.unitId)?.status).toBe("Sold");
    expect(new Set(inventory.buildings.map((b) => b.unitId)).size).toBe(inventory.buildings.length);
  });

  it("keeps every home inside its own plot, never on a neighbour", async () => {
    const site = (await source.getSite3D("dwc-2"))!;
    const inside = (p: number[], ring: number[][]) => {
      let c = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i], [xj, yj] = ring[j];
        if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
      }
      return c;
    };
    let placed = 0;
    for (const b of inventory.buildings) {
      const u = byId.get(b.unitId)!;
      const slot = homeSlot(u, site.centre, site.plotFacts[u.id]?.widthM);
      if (!slot) continue;
      placed++;
      const n = [Math.sin(slot.rotY), -Math.cos(slot.rotY)], t = [-n[1], n[0]];
      const ring = u.geometry!.polygon.map((p) => [p[0] - site.centre[0], p[1] - site.centre[1]]);
      for (const [a, o] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = [slot.house[0] + t[0] * a * slot.W / 2 + n[0] * o * slot.D / 2, slot.house[1] + t[1] * a * slot.W / 2 + n[1] * o * slot.D / 2];
        expect(inside(p, ring)).toBe(true);
      }
      // No other plot contains the house centre.
      for (const other of units) if (other.id !== u.id && other.geometry) {
        const r = other.geometry.polygon.map((p) => [p[0] - site.centre[0], p[1] - site.centre[1]]);
        expect(inside(slot.house, r)).toBe(false);
      }
    }
    expect(placed).toBeGreaterThan(inventory.buildings.length * 0.9);
  });

  it("has both finished homes and homes under construction", () => {
    const stages = new Set(inventory.buildings.map((b) => b.stage));
    expect(stages).toEqual(new Set(["built", "under-construction"]));
  });
});

describe("far landmarks", async () => {
  const site = (await source.getSite3D("dwc-2"))!;
  const inventory = (await loadDemoInventory("dwc-2"))!;

  it("turn the airport and station off the approach roads, but stay near their real direction", () => {
    const roads = toHorizon(site).flatMap((r) => [r.line[0], r.line[r.line.length - 1]].filter((p) => Math.hypot(p[0], p[1]) > 600).map((p) => ((Math.atan2(p[0], p[1]) * 180) / Math.PI + 360) % 360));
    const diff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
    for (const p of inventory.surroundings.filter((x) => x.kind === "airport" || x.kind === "station")) {
      const b = clearBearing(p, roads);
      for (const r of roads) expect(diff(b, r)).toBeGreaterThan(10);
      expect(diff(b, p.bearingDeg)).toBeLessThan(30);
    }
  });
});
