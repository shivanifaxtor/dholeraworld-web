import "server-only";
import { z } from "zod";
import * as S from "../schemas";
import type { DataConfig } from "../config";
import type { DataSource, Unit } from "../types";

/**
 * ERP API source. The ERP owns inventory (unit status) and enquiries; content
 * (copy, projects, approvals) and unit outlines stay with the JSON source
 * until the API serves them.
 *
 * Assumed contract, to confirm with the backend team (docs/data-layer.md):
 *   GET  {API_BASE_URL}/projects/{projectId}/units  → Unit[] (geometry optional)
 *   POST {API_BASE_URL}/enquiries                   → { ok: true, reference }
 */
const ApiUnit = S.Unit.extend({ geometry: S.UnitGeometry.nullable().optional() });

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function createApiSource(config: DataConfig, fallback: DataSource, fetchImpl: typeof fetch = fetch): DataSource {
  const base = config.API_BASE_URL!.replace(/\/+$/, "");

  async function request<T extends z.ZodType>(path: string, schema: T, init?: RequestInit): Promise<z.output<T>> {
    const res = await fetchImpl(`${base}${path}`, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...(config.API_TOKEN ? { Authorization: `Bearer ${config.API_TOKEN}` } : {}),
        ...init?.headers,
      },
      signal: AbortSignal.timeout(config.API_TIMEOUT_MS),
    });
    if (!res.ok) throw new ApiError(`${init?.method ?? "GET"} ${path} failed: ${res.status}`, res.status);
    const parsed = schema.safeParse(await res.json());
    if (!parsed.success) throw new ApiError(`${path} returned unexpected data:\n${z.prettifyError(parsed.error)}`);
    return parsed.data;
  }

  return {
    ...fallback,
    name: "api",

    async getUnits(projectId): Promise<Unit[]> {
      const [remote, local] = await Promise.all([
        request(`/projects/${encodeURIComponent(projectId)}/units`, z.array(ApiUnit)),
        fallback.getUnits(projectId),
      ]);
      // The ERP knows status; the CAD outlines come from our own data.
      const outlines = new Map(local.map((u) => [u.id, u.geometry]));
      return remote.map((u) => ({ ...u, geometry: u.geometry ?? outlines.get(u.id) ?? null }));
    },

    submitEnquiry: (e) =>
      request("/enquiries", S.EnquiryResult, { method: "POST", body: JSON.stringify(e) }),
  };
}
