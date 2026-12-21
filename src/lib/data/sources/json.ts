import "server-only";
import { z } from "zod";
import siteJson from "@content/site.json";
import projectsJson from "@content/projects.json";
import approvalsJson from "@content/approvals.json";
import amenitiesJson from "@content/amenities.json";
import locationJson from "@content/location.json";
import heroJson from "@content/hero.json";
import sunlightJson from "@content/sunlight.json";
import { inventory } from "@/data/generated/registry";
import * as S from "../schemas";
import type { DataSource, Enquiry, Unit } from "../types";
import { makeReference, sendEnquiryEmail } from "../enquiry/email";
import { isMailConfigured } from "../config";

/** Shape of src/data/generated/<project>.plots.json, written by scripts/ingest. */
const GeneratedUnits = z.object({
  meta: z.object({ projectId: z.string(), unitType: S.UnitType, inventoryAsOf: S.IsoDate }),
  // Ingestion diagnostics (geometryCheck) are not in the schema, so parsing drops them.
  plots: z.array(S.Unit.omit({ projectId: true, unitType: true })),
});

const GeneratedSite = z.object({
  meta: z.object({ projectId: z.string(), inventoryAsOf: S.IsoDate, size: z.tuple([z.number(), z.number()]) }),
  boundary: S.SiteMap.shape.boundary,
  greens: S.SiteMap.shape.greens,
  commonPlots: S.SiteMap.shape.commonPlots,
  roadLabels: S.SiteMap.shape.roadLabels,
});

/** Parse once per process; a content error fails loudly on first use. */
function once<T>(load: () => T): () => T {
  let value: { v: T } | undefined;
  return () => (value ??= { v: load() }).v;
}

function parse<T extends z.ZodType>(schema: T, data: unknown, file: string): z.output<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new Error(`Invalid content in ${file}:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

const site = once(() => parse(S.SiteConfig, siteJson, "data-src/content/site.json"));
const projects = once(() =>
  parse(z.object({ projects: z.array(S.Project) }), projectsJson, "data-src/content/projects.json").projects,
);
const approvals = once(() =>
  parse(z.object({ approvals: z.array(S.Approval) }), approvalsJson, "data-src/content/approvals.json").approvals,
);
const amenities = once(() =>
  parse(z.object({ amenities: z.array(S.Amenity) }), amenitiesJson, "data-src/content/amenities.json").amenities,
);
const location = once(() => parse(S.Location, locationJson, "data-src/content/location.json"));
const hero = once(() => parse(S.HeroScene, heroJson, "data-src/content/hero.json"));
const sunlight = once(() => parse(S.SunlightStudy, sunlightJson, "data-src/content/sunlight.json"));

export async function loadUnits(projectId: string): Promise<Unit[]> {
  const entry = inventory[projectId];
  if (!entry) return [];
  const data = parse(GeneratedUnits, await entry.units(), `src/data/generated/${projectId}.plots.json`);
  return data.plots.map((u) => ({
    ...u,
    projectId: data.meta.projectId,
    unitType: data.meta.unitType,
  }));
}

export function createJsonSource(
  deps: { sendEnquiry?: (e: Enquiry) => ReturnType<typeof sendEnquiryEmail> } = {},
): DataSource {
  // TODO(DEMO-REPLACE): with no email delivery set up, the form runs as a demo: nothing is sent or saved.
  // Set SMTP_* and ENQUIRY_* in the environment (or DATA_SOURCE=api) before going live.
  const sendEnquiry =
    deps.sendEnquiry ??
    ((e: Enquiry) => (isMailConfigured() ? sendEnquiryEmail(e) : Promise.resolve({ ok: true as const, reference: makeReference(), demo: true })));
  return {
    name: "json",
    getSiteConfig: async () => site(),
    getProjects: async () => projects(),
    getApprovals: async () => approvals(),
    getAmenities: async () => amenities(),
    getLocation: async () => location(),
    getHeroScene: async () => hero(),
    getSunlightStudy: async () => sunlight(),
    getUnits: loadUnits,
    async getSite3D(projectId) {
      const load = inventory[projectId]?.site3d;
      if (!load) return null;
      return parse(S.Site3D, await load(), `src/data/generated/${projectId}.site3d.json`);
    },

    // No real nearby-places feed yet: the ERP or an OpenStreetMap step in data:build will fill this.
    async getSurroundings() {
      return null;
    },

    async getSiteMap(projectId) {
      const entry = inventory[projectId];
      if (!entry) return null;
      const d = parse(GeneratedSite, await entry.siteMap(), `src/data/generated/${projectId}.site.json`);
      return {
        projectId: d.meta.projectId,
        inventoryAsOf: d.meta.inventoryAsOf,
        size: d.meta.size,
        boundary: d.boundary,
        greens: d.greens,
        commonPlots: d.commonPlots,
        roadLabels: d.roadLabels,
      };
    },
    submitEnquiry: (e) => sendEnquiry(e),
  };
}
