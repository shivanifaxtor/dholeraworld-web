/**
 * Dates across the site read "26 Jan 2026".
 *
 * Month names come from this list, not from Intl: some ICU versions print
 * September as "Sept" in en-GB.
 */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** The site's audience is in India; instants are shown in IST. */
export const DISPLAY_TIME_ZONE = "Asia/Kolkata";

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

function partsInZone(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute") };
}

/**
 * "2026-01-26" → "26 Jan 2026". A date-only string is a calendar date and is
 * never shifted by time zone. A Date or full ISO timestamp is shown in IST.
 */
export function formatDate(value: string | Date, timeZone: string = DISPLAY_TIME_ZONE): string {
  if (typeof value === "string") {
    const m = DATE_ONLY.exec(value);
    if (m) {
      const [, y, mo, d] = m;
      const month = MONTHS[Number(mo) - 1];
      if (!month || Number(d) < 1 || Number(d) > 31) throw new RangeError(`Invalid date: ${value}`);
      return `${Number(d)} ${month} ${y}`;
    }
  }
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) throw new RangeError(`Invalid date: ${String(value)}`);
  const { year, month, day } = partsInZone(date, timeZone);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

/** "26 Jan 2026, 14:05" in IST, for timestamps such as enquiry receipts. */
export function formatDateTime(value: string | Date, timeZone: string = DISPLAY_TIME_ZONE): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) throw new RangeError(`Invalid date: ${String(value)}`);
  const { hour, minute } = partsInZone(date, timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${formatDate(date, timeZone)}, ${pad(hour)}:${pad(minute)}`;
}

/** "2026-01-26" for a Date, in IST. */
export function toIsoDate(date: Date, timeZone: string = DISPLAY_TIME_ZONE): string {
  const { year, month, day } = partsInZone(date, timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${year}-${pad(month)}-${pad(day)}`;
}
