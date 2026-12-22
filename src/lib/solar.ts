/**
 * Sun position for the sunlight study (NOAA / Astronomical Almanac low-precision
 * formulas, accurate to about 0.1°, plenty for shadows).
 */
const RAD = Math.PI / 180;

export type SunPosition = {
  /** Degrees clockwise from north (90 = east). */
  azimuth: number;
  /** Degrees above the horizon; negative at night. */
  elevation: number;
};

export function sunPosition(instant: Date, latitude: number, longitude: number): SunPosition {
  const n = instant.getTime() / 86_400_000 + 2440587.5 - 2451545.0; // days since J2000.0
  const L = mod(280.46 + 0.9856474 * n, 360);
  const g = mod(357.528 + 0.9856003 * n, 360) * RAD;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const epsilon = (23.439 - 0.0000004 * n) * RAD;

  const rightAscension = Math.atan2(Math.cos(epsilon) * Math.sin(lambda), Math.cos(lambda));
  const declination = Math.asin(Math.sin(epsilon) * Math.sin(lambda));
  const gmstHours = mod(18.697374558 + 24.06570982441908 * n, 24);
  const hourAngle = (gmstHours * 15 + longitude) * RAD - rightAscension;

  const lat = latitude * RAD;
  const elevation = Math.asin(
    Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle),
  );
  const azimuth = Math.atan2(
    -Math.sin(hourAngle),
    Math.tan(declination) * Math.cos(lat) - Math.sin(lat) * Math.cos(hourAngle),
  );
  return { azimuth: mod(azimuth / RAD, 360), elevation: elevation / RAD };
}

/** The UTC instant of a local wall-clock time: date "2026-12-21", hour 10.5, offset +330 min (IST). */
export function localInstant(date: string, hour: number, utcOffsetMinutes: number): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + (hour * 60 - utcOffsetMinutes) * 60_000);
}

/**
 * Local sunrise and sunset (decimal hours) for a date, found where the sun's
 * centre is 0.833° below the horizon (standard refraction + disc), searched with
 * the same model as sunPosition so the slider and the shadows always agree.
 * Rounded inwards to `stepMinutes`. Falls back to `fallback` near the poles.
 */
export function daylightHours(
  date: string,
  latitude: number,
  longitude: number,
  utcOffsetMinutes: number,
  stepMinutes = 15,
  fallback: { start: number; end: number } = { start: 6, end: 18 },
): { start: number; end: number } {
  const elev = (h: number) => sunPosition(localInstant(date, h, utcOffsetMinutes), latitude, longitude).elevation + 0.833;
  const cross = (lo: number, hi: number, rising: boolean) => {
    if (rising ? !(elev(lo) < 0 && elev(hi) > 0) : !(elev(lo) > 0 && elev(hi) < 0)) return null;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (elev(mid) > 0 === rising) hi = mid;
      else lo = mid;
    }
    return (lo + hi) / 2;
  };
  const rise = cross(0, 12, true);
  const set = cross(12, 24, false);
  if (rise == null || set == null) return fallback;
  const step = stepMinutes / 60;
  return { start: Math.ceil(rise / step) * step, end: Math.floor(set / step) * step };
}

/** Unit vector toward the sun in scene axes: x east, y up, -z north. */
export function sunDirection({ azimuth, elevation }: SunPosition): [number, number, number] {
  const a = azimuth * RAD;
  const e = elevation * RAD;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
}

export type Compass = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";
const COMPASS: Compass[] = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
export function compassPoint(azimuth: number): Compass {
  return COMPASS[Math.round(mod(azimuth, 360) / 45) % 8];
}

/** "10:30 AM" from 10.5 */
export function formatHour(hour: number): string {
  const total = Math.round(hour * 60);
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

function mod(a: number, b: number) {
  return ((a % b) + b) % b;
}
