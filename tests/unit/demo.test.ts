import { describe, expect, it } from "vitest";
import { applyDemoStatuses, loadDemoInventory, readDemoSettings } from "@/lib/data/demo";
import { createJsonSource } from "@/lib/data/sources/json";

describe("demo mode", () => {
  it("DEMO_MODE in the environment overrides the settings file", () => {
    expect(readDemoSettings({ DEMO_MODE: "false" }).enabled).toBe(false);
    expect(readDemoSettings({ DEMO_MODE: "TRUE" }).enabled).toBe(true);
  });

  it("dwc-2 sample inventory: 20% sold, 5% hold, ids exist, houses only on outlined plots", async () => {
    const units = await createJsonSource().getUnits("dwc-2");
    const inv = await loadDemoInventory("dwc-2");
    expect(inv).not.toBeNull();
    const ids = new Set(units.map((u) => u.id));
    const values = Object.values(inv!.statuses);
    expect(values.filter((s) => s === "Sold")).toHaveLength(Math.round(units.length * 0.2));
    expect(values.filter((s) => s === "Hold")).toHaveLength(Math.round(units.length * 0.05));
    for (const id of Object.keys(inv!.statuses)) expect(ids.has(id)).toBe(true);
    const outlined = new Set(units.filter((u) => u.geometry).map((u) => u.id));
    for (const b of inv!.buildings) expect(outlined.has(b.unitId)).toBe(true);
  });

  it("applies sample statuses without touching anything else", async () => {
    const units = await createJsonSource().getUnits("dwc-2");
    const inv = await loadDemoInventory("dwc-2");
    const { units: shown, demo } = applyDemoStatuses(units, inv);
    expect(demo).toBe(true);
    const changed = shown.filter((u, i) => u.status !== units[i].status);
    expect(changed).toHaveLength(Object.keys(inv!.statuses).length);
    const withoutStatus = (u: (typeof units)[number]) => ({ ...u, status: null });
    expect(shown.map(withoutStatus)).toEqual(units.map(withoutStatus));
    expect(applyDemoStatuses(units, null)).toEqual({ units, demo: false });
  });

  it("no inventory for projects without demo data", async () => {
    expect(await loadDemoInventory("dwc-1")).toBeNull();
  });
});
