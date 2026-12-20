/**
 * Calendar-date helpers.
 *
 * All planning dates (start/due/target) are whole days stored as PostgreSQL DATE
 * and exchanged as ISO "YYYY-MM-DD" strings. Internally we treat them as UTC
 * midnight so arithmetic never shifts with the server's or browser's timezone.
 * "Today" is resolved in the user's configured IANA timezone (default Asia/Jakarta).
 */

export const DAY_MS = 86_400_000;
export type ISODate = string;

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isISODate(value: unknown): value is ISODate {
  if (typeof value !== "string" || !ISO_RE.test(value)) return false;
  const d = parseISODate(value);
  return toISODate(d) === value;
}

export function parseISODate(s: ISODate): Date {
  const m = ISO_RE.exec(s);
  if (!m) throw new Error(`Invalid date: ${s}`);
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

export function toISODate(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}

/** Days since 1970-01-01 (UTC). */
export function dayNumber(s: ISODate | Date): number {
  const d = typeof s === "string" ? parseISODate(s) : s;
  return Math.floor(d.getTime() / DAY_MS);
}

export function fromDayNumber(n: number): ISODate {
  return toISODate(new Date(n * DAY_MS));
}

export function addDays(s: ISODate, n: number): ISODate {
  return fromDayNumber(dayNumber(s) + n);
}

/** b - a in days */
export function diffDays(a: ISODate, b: ISODate): number {
  return dayNumber(b) - dayNumber(a);
}

export function todayISO(timeZone = "Asia/Jakarta"): ISODate {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return toISODate(new Date());
  }
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function yearOf(s: ISODate) {
  return Number(s.slice(0, 4));
}
export function monthOf(s: ISODate) {
  return Number(s.slice(5, 7)) - 1; // 0..11
}
export function dateOf(s: ISODate) {
  return Number(s.slice(8, 10));
}
export function quarterOf(s: ISODate) {
  return Math.floor(monthOf(s) / 3) + 1; // 1..4
}
/** 0 = Sunday … 6 = Saturday */
export function weekdayOf(s: ISODate) {
  return parseISODate(s).getUTCDay();
}

export function makeDate(year: number, month0: number, day: number): ISODate {
  return toISODate(new Date(Date.UTC(year, month0, day)));
}

export function startOfMonth(s: ISODate): ISODate {
  return makeDate(yearOf(s), monthOf(s), 1);
}
export function endOfMonth(s: ISODate): ISODate {
  return makeDate(yearOf(s), monthOf(s) + 1, 0);
}
export function daysInMonth(year: number, month0: number) {
  return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
}
export function startOfYear(year: number): ISODate {
  return makeDate(year, 0, 1);
}
export function endOfYear(year: number): ISODate {
  return makeDate(year, 11, 31);
}
export function daysInYear(year: number) {
  return diffDays(startOfYear(year), endOfYear(year)) + 1;
}
export function startOfQuarter(year: number, q: number): ISODate {
  return makeDate(year, (q - 1) * 3, 1);
}
export function endOfQuarter(year: number, q: number): ISODate {
  return makeDate(year, q * 3, 0);
}
export function startOfWeek(s: ISODate, weekStartsOn = 1): ISODate {
  const wd = weekdayOf(s);
  const delta = (wd - weekStartsOn + 7) % 7;
  return addDays(s, -delta);
}
export function endOfWeek(s: ISODate, weekStartsOn = 1): ISODate {
  return addDays(startOfWeek(s, weekStartsOn), 6);
}

/** Adds months, clamping the day to the end of the target month. */
export function addMonths(s: ISODate, n: number): ISODate {
  const y = yearOf(s);
  const m = monthOf(s) + n;
  const targetYear = y + Math.floor(m / 12);
  const targetMonth = ((m % 12) + 12) % 12;
  const day = Math.min(dateOf(s), daysInMonth(targetYear, targetMonth));
  return makeDate(targetYear, targetMonth, day);
}

/** ISO-8601 week number */
export function isoWeek(s: ISODate): number {
  const d = parseISODate(s);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7);
}

export function maxDate(a: ISODate, b: ISODate) {
  return a > b ? a : b;
}
export function minDate(a: ISODate, b: ISODate) {
  return a < b ? a : b;
}
/** Inclusive range overlap */
export function overlaps(aStart: ISODate, aEnd: ISODate, bStart: ISODate, bEnd: ISODate) {
  return aStart <= bEnd && bStart <= aEnd;
}

/** Count Mon–Fri days in an inclusive range */
export function workingDaysBetween(start: ISODate, end: ISODate): number {
  let count = 0;
  for (let n = dayNumber(start); n <= dayNumber(end); n++) {
    const wd = new Date(n * DAY_MS).getUTCDay();
    if (wd !== 0 && wd !== 6) count++;
  }
  return count;
}

export const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
export const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function formatDate(s: ISODate | null | undefined, style: "short" | "medium" | "long" = "medium"): string {
  if (!s) return "—";
  const y = yearOf(s);
  const m = monthOf(s);
  const d = dateOf(s);
  if (style === "short") return `${d} ${MONTHS_SHORT[m]}`;
  if (style === "long") return `${WEEKDAYS_SHORT[weekdayOf(s)]}, ${d} ${MONTHS_LONG[m]} ${y}`;
  return `${d} ${MONTHS_SHORT[m]} ${y}`;
}

export function formatRange(a: ISODate, b: ISODate): string {
  if (a === b) return formatDate(a);
  if (yearOf(a) === yearOf(b)) return `${formatDate(a, "short")} – ${formatDate(b)}`;
  return `${formatDate(a)} – ${formatDate(b)}`;
}

export function formatDateTime(iso: string | Date, timeZone = "Asia/Jakarta"): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone,
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(d);
  } catch {
    return d.toISOString();
  }
}

export function relativeDays(target: ISODate, today: ISODate): string {
  const d = diffDays(today, target);
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d === -1) return "Yesterday";
  if (d > 0) return `in ${d} days`;
  return `${-d} days ago`;
}
