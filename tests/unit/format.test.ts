import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, toIsoDate } from "@/lib/format/date";
import { formatArea, sqYdToSqM } from "@/lib/format/area";

describe("formatDate", () => {
  it('formats a calendar date as "26 Jan 2026"', () => {
    expect(formatDate("2026-01-26")).toBe("26 Jan 2026");
    expect(formatDate("2026-12-20")).toBe("20 Dec 2026");
  });

  it('uses "Sep", not "Sept"', () => {
    expect(formatDate("2026-09-05")).toBe("5 Sep 2026");
  });

  it("does not shift a date-only value by time zone", () => {
    expect(formatDate("2026-01-01", "America/Los_Angeles")).toBe("1 Jan 2026");
  });

  it("shows instants in IST", () => {
    // 20:00 UTC on 25 Jan is 01:30 IST on 26 Jan
    expect(formatDate(new Date("2026-01-25T20:00:00Z"))).toBe("26 Jan 2026");
    expect(formatDate("2026-01-25T20:00:00Z")).toBe("26 Jan 2026");
    expect(formatDateTime("2026-01-25T20:00:00Z")).toBe("26 Jan 2026, 01:30");
    expect(toIsoDate(new Date("2026-01-25T20:00:00Z"))).toBe("2026-01-26");
  });

  it("rejects invalid input", () => {
    expect(() => formatDate("2026-13-01")).toThrow(RangeError);
    expect(() => formatDate("not a date")).toThrow(RangeError);
  });
});

describe("area", () => {
  it("formats with Indian grouping", () => {
    expect(formatArea(234.67)).toBe("234.67");
    expect(formatArea(21000)).toBe("21,000");
    expect(formatArea(1234567)).toBe("12,34,567");
  });

  it("converts sq. yd. to sq. m.", () => {
    expect(sqYdToSqM(21000)).toBeCloseTo(17558.67, 1);
  });
});
