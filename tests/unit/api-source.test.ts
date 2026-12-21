import { describe, expect, it, vi } from "vitest";
import { createApiSource, ApiError } from "@/lib/data/sources/api";
import type { DataSource, Unit } from "@/lib/data/types";

const geometry = { polygon: [[0, 0], [1, 0], [1, 1]] as [number, number][], labelPoint: [0.5, 0.5] as [number, number] };
const unit = (n: number, extra: Partial<Unit> = {}): Unit => ({
  id: `DWC2-${String(n).padStart(3, "0")}`,
  projectId: "dwc-2",
  unitType: "plot",
  number: n,
  areaSqYd: 230,
  plcCategory: null,
  surveyNos: ["171"],
  facing: "East",
  status: "Available",
  geometry,
  ...extra,
});

const fallback = {
  name: "json",
  getUnits: async () => [unit(1), unit(2)],
  getProjects: async () => [],
} as unknown as DataSource;

const config = { DATA_SOURCE: "api", API_BASE_URL: "https://erp.example/api/", API_TOKEN: "t", API_TIMEOUT_MS: 1000 } as const;

const respond = (body: unknown, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

describe("API source", () => {
  it("takes status from the API and outlines from local data", async () => {
    const fetchMock = respond([{ ...unit(1, { status: "Sold" }), geometry: undefined }, { ...unit(2), geometry: null }]);
    const src = createApiSource(config, fallback, fetchMock);
    const units = await src.getUnits("dwc-2");
    expect(units[0].status).toBe("Sold");
    expect(units[0].geometry).toEqual(geometry);
    expect(units[1].geometry).toEqual(geometry);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://erp.example/api/projects/dwc-2/units");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer t");
  });

  it("rejects data that does not match the contract", async () => {
    const src = createApiSource(config, fallback, respond([{ id: "DWC2-001" }]));
    await expect(src.getUnits("dwc-2")).rejects.toBeInstanceOf(ApiError);
  });

  it("surfaces HTTP errors", async () => {
    const src = createApiSource(config, fallback, respond({}, 503));
    await expect(src.getUnits("dwc-2")).rejects.toMatchObject({ status: 503 });
  });

  it("posts enquiries to the API", async () => {
    const fetchMock = respond({ ok: true, reference: "ERP-1" });
    const src = createApiSource(config, fallback, fetchMock);
    const result = await src.submitEnquiry({ name: "Asha", phone: "9876543210", intent: "price", unitId: "DWC2-001" });
    expect(result).toEqual({ ok: true, reference: "ERP-1" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://erp.example/api/enquiries");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toMatchObject({ unitId: "DWC2-001" });
  });

  it("keeps content from the fallback source", async () => {
    const src = createApiSource(config, fallback, respond([]));
    expect(src.getProjects).toBe(fallback.getProjects);
  });
});
