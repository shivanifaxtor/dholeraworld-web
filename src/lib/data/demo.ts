// TODO(DEMO-REPLACE): everything served from this file is SAMPLE data, marked "Demo" in the UI.
/**
 * Demo mode: sample data from data-src/demo for what does not exist yet
 * (plot statuses, sample buildings, the tower...). Real data always wins
 * when demo mode is off. Anything shown from here carries a "Demo" badge.
 */
import settingsJson from "@demo/settings.json";
import { demoInventories } from "@/data/generated/demo-registry";
import { DemoInventory, DemoSettings } from "./schemas";
import type { EnvVars } from "./config";
import type { DemoInventory as DemoInventoryT, DemoSettings as DemoSettingsT, Unit } from "./types";

function parse<T>(schema: { safeParse(v: unknown): { success: true; data: T } | { success: false; error: unknown } }, value: unknown, file: string): T {
  const r = schema.safeParse(value);
  if (!r.success) throw new Error(`${file} is not valid demo data: ${String(r.error)}`);
  return r.data;
}

/** DEMO_MODE=true|false in the environment overrides data-src/demo/settings.json. */
export function readDemoSettings(env: EnvVars = process.env): DemoSettingsT {
  const settings = parse(DemoSettings, settingsJson, "data-src/demo/settings.json");
  const flag = env.DEMO_MODE?.trim().toLowerCase();
  if (flag === "true" || flag === "false") return { ...settings, enabled: flag === "true" };
  return settings;
}

export async function loadDemoInventory(projectId: string): Promise<DemoInventoryT | null> {
  const load = demoInventories[projectId];
  if (!load) return null;
  return parse(DemoInventory, await load(), `data-src/demo/${projectId}.inventory.json`);
}

/** Units with sample statuses applied. `demo` lists the units whose status is sample data. */
export function applyDemoStatuses(units: Unit[], inventory: DemoInventoryT | null): { units: Unit[]; demo: boolean } {
  if (!inventory || Object.keys(inventory.statuses).length === 0) return { units, demo: false };
  return {
    units: units.map((u) => (inventory.statuses[u.id] ? { ...u, status: inventory.statuses[u.id] } : u)),
    demo: true,
  };
}
