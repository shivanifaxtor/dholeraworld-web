/**
 * The only way the app reads data. Components never import JSON or call
 * fetch for content: they call these functions.
 *
 * Switching to the ERP API is a config change (DATA_SOURCE=api) plus the API
 * source in ./sources/api.ts; nothing outside this folder changes.
 */
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { readDataConfig } from "./config";
import { applyDemoStatuses, loadDemoInventory, readDemoSettings } from "./demo";
import { EnquiryInput } from "./schemas";
import { createApiSource } from "./sources/api";
import { createJsonSource } from "./sources/json";
import type { DataSource, EnquiryInput as EnquiryInputT, EnquiryResult, Facility, Place, Unit } from "./types";

export type * from "./types";
export { isPreferredLocation, summariseUnits } from "./units";

/** Cache tags, for revalidateTag() when the ERP reports a change. */
export const tags = {
  content: "content",
  units: (projectId: string) => `units:${projectId}`,
} as const;

let source: DataSource | undefined;
function getSource(): DataSource {
  if (!source) {
    const config = readDataConfig();
    const json = createJsonSource();
    source = config.DATA_SOURCE === "api" ? createApiSource(config, json) : json;
  }
  return source;
}

export async function getSiteConfig() {
  "use cache";
  cacheTag(tags.content);
  cacheLife("days");
  return getSource().getSiteConfig();
}

export async function getProjects() {
  "use cache";
  cacheTag(tags.content);
  cacheLife("days");
  return getSource().getProjects();
}

export async function getProject(idOrSlug: string) {
  const all = await getProjects();
  return all.find((p) => p.id === idOrSlug || p.slug === idOrSlug) ?? null;
}

export async function getApprovals() {
  "use cache";
  cacheTag(tags.content);
  cacheLife("days");
  return getSource().getApprovals();
}

export async function getAmenities() {
  "use cache";
  cacheTag(tags.content);
  cacheLife("days");
  return getSource().getAmenities();
}

export async function getLocation() {
  "use cache";
  cacheTag(tags.content);
  cacheLife("days");
  return getSource().getLocation();
}

export async function getHeroScene() {
  "use cache";
  cacheTag(tags.content);
  cacheLife("days");
  return getSource().getHeroScene();
}

export async function getSunlightStudy() {
  "use cache";
  cacheTag(tags.content);
  cacheLife("days");
  return getSource().getSunlightStudy();
}

/**
 * Units of a project. Status can change, so this is kept fresher than content.
 * In demo mode, sample statuses from data-src/demo replace the real ones.
 */
export async function getUnits(projectId: string): Promise<Unit[]> {
  "use cache";
  cacheTag(tags.units(projectId));
  cacheLife("minutes");
  const units = await getSource().getUnits(projectId);
  if (!readDemoSettings().enabled) return units;
  return applyDemoStatuses(units, await loadDemoInventory(projectId)).units;
}

// TODO(DEMO-REPLACE): demo mode shows SAMPLE statuses and houses from data-src/demo.
// Turn it off (data-src/demo/settings.json or DEMO_MODE=false) once the ERP sends real status.
/** Demo-mode switch and badge text. */
export async function getDemoSettings() {
  "use cache";
  cacheTag(tags.content);
  cacheLife("days");
  return readDemoSettings();
}

/** Sample inventory (statuses, houses) of a project; null when demo mode is off or there is none. */
export async function getDemoInventory(projectId: string) {
  "use cache";
  cacheTag(tags.content);
  cacheLife("days");
  return readDemoSettings().enabled ? loadDemoInventory(projectId) : null;
}

export async function getUnit(projectId: string, unitId: string): Promise<Unit | null> {
  const units = await getUnits(projectId);
  return units.find((u) => u.id === unitId) ?? null;
}

export async function getSiteMap(projectId: string) {
  "use cache";
  cacheTag(tags.content);
  cacheLife("days");
  return getSource().getSiteMap(projectId);
}

/** Procedural 3D site (roads, pads, wall, gate, trees, plot facts); null when not built. */
export async function getSite3D(projectId: string) {
  "use cache";
  cacheTag(tags.content);
  cacheLife("days");
  return getSource().getSite3D(projectId);
}

/**
 * Places around a project for the 3D surroundings. Real ones from the source
 * (ERP, or OpenStreetMap at data build) win; otherwise, in demo mode, the
 * sample places from data-src/demo, flagged demo so the UI shows the badge.
 */
export async function getSurroundings(projectId: string): Promise<{ places: Place[]; facilities: Facility[]; demo: boolean }> {
  "use cache";
  cacheTag(tags.content);
  cacheLife("days");
  const real = await getSource().getSurroundings(projectId);
  if (real && real.length > 0) return { places: real, facilities: [], demo: false };
  if (!readDemoSettings().enabled) return { places: [], facilities: [], demo: false };
  const inventory = await loadDemoInventory(projectId);
  // TODO(DEMO-REPLACE): sample amenities and landmarks until real positions come from the client/ERP.
  return { places: inventory?.surroundings ?? [], facilities: inventory?.facilities ?? [], demo: true };
}

export class EnquiryValidationError extends Error {
  constructor(readonly fieldErrors: Record<string, string[]>) {
    super("Invalid enquiry");
    this.name = "EnquiryValidationError";
  }
}

/** Validate and deliver an enquiry (email today, ERP API later). Never cached. */
export async function submitEnquiry(input: EnquiryInputT): Promise<EnquiryResult> {
  const parsed = EnquiryInput.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      (fieldErrors[key] ??= []).push(issue.message);
    }
    throw new EnquiryValidationError(fieldErrors);
  }
  return getSource().submitEnquiry(parsed.data);
}
