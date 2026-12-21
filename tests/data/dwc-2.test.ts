/**
 * Invariants of the generated DWC-2 dataset and the content files.
 * A failure here means `npm run data:build` or a content edit broke the data.
 */
import { describe, expect, it } from "vitest";
import { createJsonSource } from "@/lib/data/sources/json";
import fixes from "../../data-src/overrides/dwc-2.label-fixes.json";

const source = createJsonSource({ sendEnquiry: async () => ({ ok: true, reference: "test" }) });

describe("DWC-2 units", async () => {
  const units = await source.getUnits("dwc-2");
  const missing = new Set(fixes.missingGeometry.map((m) => m.plotNo));

  it("has every plot of the Excel sheet, once, in order", () => {
    expect(units).toHaveLength(370);
    expect(units.map((u) => u.number)).toEqual(Array.from({ length: 370 }, (_, i) => i + 1));
    expect(new Set(units.map((u) => u.id)).size).toBe(370);
    expect(units[0].id).toBe("DWC2-001");
  });

  it("marks every plot Available for now", () => {
    expect(units.every((u) => u.status === "Available")).toBe(true);
  });

  it("has an outline for every plot except the ones listed as missing", () => {
    const without = units.filter((u) => u.geometry === null).map((u) => u.number);
    expect(without).toEqual([...missing]);
  });

  it("keeps outlines inside the site", async () => {
    const site = await source.getSiteMap("dwc-2");
    expect(site).not.toBeNull();
    const [w, h] = site!.size;
    for (const u of units) {
      for (const [x, y] of u.geometry?.polygon ?? []) {
        expect(x).toBeGreaterThanOrEqual(-0.01);
        expect(y).toBeGreaterThanOrEqual(-0.01);
        expect(x).toBeLessThanOrEqual(w + 0.01);
        expect(y).toBeLessThanOrEqual(h + 0.01);
      }
    }
  });

  it("does not expose ingestion diagnostics or prices", () => {
    for (const u of units) {
      expect(u).not.toHaveProperty("geometryCheck");
      expect(Object.keys(u).some((k) => /price|rate|plc(?!Category)/i.test(k))).toBe(false);
    }
  });

  it("returns no units for a project without inventory data", async () => {
    expect(await source.getUnits("dwc-1")).toEqual([]);
    expect(await source.getSiteMap("dwc-1")).toBeNull();
  });
});

describe("content", async () => {
  it("parses every content file", async () => {
    await expect(source.getSiteConfig()).resolves.toBeTruthy();
    await expect(source.getApprovals()).resolves.toBeInstanceOf(Array);
    await expect(source.getLocation()).resolves.toBeTruthy();
    await expect(source.getHeroScene()).resolves.toBeTruthy();
  });

  it("links projects only to amenities that exist", async () => {
    const ids = new Set((await source.getAmenities()).map((a) => a.id));
    for (const p of await source.getProjects()) {
      for (const a of p.amenityIds) expect(ids, `${p.id} → ${a}`).toContain(a);
    }
  });

  it("points the layout section at a project with an interactive layout and data", async () => {
    const site = await source.getSiteConfig();
    const project = (await source.getProjects()).find((p) => p.id === site.sections.layout.projectId);
    expect(project?.hasInteractiveLayout).toBe(true);
    expect((await source.getUnits(project!.id)).length).toBeGreaterThan(0);
  });

  it("has unique project ids and slugs", async () => {
    const projects = await source.getProjects();
    expect(new Set(projects.map((p) => p.id)).size).toBe(projects.length);
    expect(new Set(projects.map((p) => p.slug)).size).toBe(projects.length);
  });
});

describe("DWC-2 3D site (site3d)", async () => {
  const site = await source.getSite3D("dwc-2");
  const units = await source.getUnits("dwc-2");

  it("is generated from the layout and parses", () => {
    expect(site).not.toBeNull();
    expect(site!.projectId).toBe("dwc-2");
    expect(site!.boundary.length).toBeGreaterThan(0);
    expect(site!.roads.length).toBeGreaterThan(0);
  });

  it("places the gate and the community centre from the layout", () => {
    expect(site!.gate).not.toBeNull();
    expect(site!.community).not.toBeNull();
    expect(site!.internalRoads.some((r) => r.entrance)).toBe(true);
  });

  it("has facts (size, road, park) for every plot that has an outline", () => {
    const drawn = units.filter((u) => u.geometry !== null);
    for (const u of drawn) expect(site!.plotFacts[u.id], u.id).toBeDefined();
  });

  it("returns null for a project without a 3D site", async () => {
    expect(await source.getSite3D("no-such-project")).toBeNull();
  });
});
