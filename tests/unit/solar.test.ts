import { describe, expect, it } from "vitest";
import { compassPoint, formatHour, localInstant, sunDirection, sunPosition } from "@/lib/solar";

const LAT = 22.25;
const LON = 72.19;
const IST = 330;

/** Highest elevation of the day, searched minute by minute. */
function noon(date: string) {
  let best = { hour: 0, elevation: -90, azimuth: 0 };
  for (let m = 9 * 60; m <= 15 * 60; m++) {
    const p = sunPosition(localInstant(date, m / 60, IST), LAT, LON);
    if (p.elevation > best.elevation) best = { hour: m / 60, ...p };
  }
  return best;
}

describe("sunPosition at Dholera (22.25° N)", () => {
  it("noon elevation is 90° − latitude + declination", () => {
    expect(noon("2026-03-20").elevation).toBeCloseTo(90 - LAT, 0); // equinox, declination ≈ 0
    // June: declination (23.44°) is north of Dholera, so the sun passes just north of overhead.
    expect(noon("2026-06-21").elevation).toBeCloseTo(90 - (23.44 - LAT), 0); // ≈ 88.8
    expect(compassPoint(noon("2026-06-21").azimuth)).toBe("N");
    expect(noon("2026-12-21").elevation).toBeCloseTo(90 - LAT - 23.44, 0); // ≈ 44.3
  });

  it("solar noon is about 12:41 IST (longitude 72.19° vs the 82.5° IST meridian)", () => {
    const h = noon("2026-03-20").hour;
    expect(h).toBeGreaterThan(12.5);
    expect(h).toBeLessThan(12.85);
  });

  it("winter sun is in the south at noon, rises in the south-east and sets in the south-west", () => {
    expect(compassPoint(noon("2026-12-21").azimuth)).toBe("S");
    const morning = sunPosition(localInstant("2026-12-21", 8, IST), LAT, LON);
    const evening = sunPosition(localInstant("2026-12-21", 17.5, IST), LAT, LON);
    expect(morning.azimuth).toBeGreaterThan(90);
    expect(morning.azimuth).toBeLessThan(180);
    expect(evening.azimuth).toBeGreaterThan(180);
    expect(evening.azimuth).toBeLessThan(270);
  });

  it("is below the horizon before dawn", () => {
    expect(sunPosition(localInstant("2026-12-21", 6, IST), LAT, LON).elevation).toBeLessThan(0);
  });
});

describe("helpers", () => {
  it("localInstant converts IST wall time to UTC", () => {
    expect(localInstant("2026-12-21", 10.5, IST).toISOString()).toBe("2026-12-21T05:00:00.000Z");
  });
  it("sunDirection points east at azimuth 90 and up at elevation 90", () => {
    const [x, y, z] = sunDirection({ azimuth: 90, elevation: 0 });
    expect(x).toBeCloseTo(1);
    expect(y).toBeCloseTo(0);
    expect(z).toBeCloseTo(0);
    expect(sunDirection({ azimuth: 0, elevation: 90 })[1]).toBeCloseTo(1);
    expect(sunDirection({ azimuth: 0, elevation: 0 })[2]).toBeCloseTo(-1); // north is -z
  });
  it("formatHour", () => {
    expect(formatHour(6)).toBe("6:00 AM");
    expect(formatHour(10.5)).toBe("10:30 AM");
    expect(formatHour(12)).toBe("12:00 PM");
    expect(formatHour(18)).toBe("6:00 PM");
  });
});
