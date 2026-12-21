import { beforeEach, describe, expect, it, vi } from "vitest";
import { EnquiryInput } from "@/lib/data/schemas";
import { makeReference, sendEnquiryEmail } from "@/lib/data/enquiry/email";
import { readDataConfig, readMailConfig } from "@/lib/data/config";

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));

const mail = readMailConfig({
  SMTP_HOST: "smtp.example",
  SMTP_USER: "u",
  SMTP_PASS: "p",
  ENQUIRY_FROM: "Site <no-reply@example.com>",
  ENQUIRY_TO: "sales@example.com, ops@example.com",
});

describe("EnquiryInput", () => {
  it("accepts an Indian mobile in common formats and normalises it", () => {
    for (const phone of ["9876543210", "+91 98765 43210", "91-9876543210"]) {
      const r = EnquiryInput.parse({ name: "Asha", phone, intent: "price" });
      expect(r.phone.replace(/^\+?91/, "")).toBe("9876543210");
    }
  });

  it("rejects bad phones, bots and over-long text", () => {
    expect(EnquiryInput.safeParse({ name: "Asha", phone: "12345", intent: "price" }).success).toBe(false);
    expect(EnquiryInput.safeParse({ name: "Asha", phone: "9876543210", intent: "price", website: "x" }).success).toBe(false);
    expect(
      EnquiryInput.safeParse({ name: "Asha", phone: "9876543210", intent: "general", message: "x".repeat(1001) }).success,
    ).toBe(false);
  });

  it("treats an empty email as no email", () => {
    expect(EnquiryInput.parse({ name: "Asha", phone: "9876543210", intent: "price", email: "" }).email).toBeUndefined();
    expect(EnquiryInput.safeParse({ name: "Asha", phone: "9876543210", intent: "price", email: "nope" }).success).toBe(false);
  });
});

describe("enquiry email", () => {
  it("sends one email with the plot and an escaped HTML body", async () => {
    const sendMail = vi.fn(async () => ({}));
    const now = new Date("2026-01-25T20:00:00Z");
    const result = await sendEnquiryEmail(
      { name: "Asha <b>", phone: "9876543210", intent: "price", unitId: "DWC2-045", projectId: "dwc-2" },
      { config: mail, now, transport: { sendMail } as never },
    );
    expect(result.reference).toMatch(/^ENQ-20260126-[0-9A-F]{4}$/);
    const msg = (sendMail.mock.calls[0] as unknown as [Record<string, unknown>])[0];
    expect(msg.to).toEqual(["sales@example.com", "ops@example.com"]);
    expect(msg.subject).toContain("DWC2-045");
    expect(msg.text).toContain("Received: 26 Jan 2026, 01:30 IST");
    expect(msg.html).toContain("Asha &lt;b&gt;");
    expect(msg.html).not.toContain("<b>");
  });

  it("reports which settings are missing", () => {
    expect(() => readMailConfig({})).toThrow(/SMTP_HOST/);
  });

  it("makes readable references", () => {
    expect(makeReference(new Date("2026-12-21T06:00:00Z"))).toMatch(/^ENQ-20261221-[0-9A-F]{4}$/);
  });
});

describe("data config", () => {
  it("defaults to JSON and requires a base URL for the API", () => {
    expect(readDataConfig({}).DATA_SOURCE).toBe("json");
    expect(() => readDataConfig({ DATA_SOURCE: "api" })).toThrow(/API_BASE_URL/);
  });
});

describe("submitEnquiry", () => {
  beforeEach(() => vi.resetModules());

  it("returns field errors for invalid input without sending", async () => {
    const { submitEnquiry, EnquiryValidationError } = await import("@/lib/data");
    const err = await submitEnquiry({ name: "A", phone: "1", intent: "price" }).catch((e) => e);
    expect(err).toBeInstanceOf(EnquiryValidationError);
    expect(Object.keys(err.fieldErrors).sort()).toEqual(["name", "phone"]);
  });
});
