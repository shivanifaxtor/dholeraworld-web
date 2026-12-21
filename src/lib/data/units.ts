import type { Unit, UnitStatus } from "./types";

/** A unit with a Preferential Location Charge category. The site shows a tag, never the charge. */
export function isPreferredLocation(unit: Pick<Unit, "plcCategory">): boolean {
  return unit.plcCategory !== null;
}

export function summariseUnits(units: Unit[]) {
  const byStatus: Record<UnitStatus, number> = { Available: 0, Hold: 0, Sold: 0 };
  let minArea = Infinity;
  let maxArea = -Infinity;
  for (const u of units) {
    byStatus[u.status] += 1;
    minArea = Math.min(minArea, u.areaSqYd);
    maxArea = Math.max(maxArea, u.areaSqYd);
  }
  return {
    total: units.length,
    byStatus,
    areaRange: units.length ? ([minArea, maxArea] as const) : null,
    withoutOutline: units.filter((u) => u.geometry === null).map((u) => u.id),
  };
}
