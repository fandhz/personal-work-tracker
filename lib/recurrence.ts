/**
 * Recurring tasks.
 * A task with a RecurrenceRule is the "current occurrence". When it is completed the
 * next occurrence is created automatically (same duration, fresh checklist) and the
 * rule moves to it. Calendars also project future occurrences virtually.
 */
import type { RecurrenceDTO } from "./types";
import { addDays, addMonths, daysInMonth, diffDays, makeDate, monthOf, startOfWeek, weekdayOf, yearOf, type ISODate } from "./dates";

/** addMonths, then snap back to the series' anchor day where the month allows it. */
function addMonthsAnchored(start: ISODate, months: number, anchorDay?: number | null): ISODate {
  const next = addMonths(start, months);
  if (!anchorDay) return next;
  const y = yearOf(next);
  const m = monthOf(next);
  return makeDate(y, m, Math.min(anchorDay, daysInMonth(y, m)));
}

export function nextOccurrenceStart(start: ISODate, rule: Pick<RecurrenceDTO, "frequency" | "interval" | "daysOfWeek" | "anchorDay">): ISODate {
  const interval = Math.max(1, rule.interval || 1);
  switch (rule.frequency) {
    case "DAILY":
      return addDays(start, interval);
    case "WEEKLY": {
      const days = [...new Set(rule.daysOfWeek)].sort();
      if (days.length === 0) return addDays(start, 7 * interval);
      const anchorWeek = startOfWeek(start, 1);
      for (let i = 1; i <= 7 * interval + 7; i++) {
        const candidate = addDays(start, i);
        const weeksApart = Math.floor(diffDays(anchorWeek, startOfWeek(candidate, 1)) / 7);
        if (weeksApart % interval !== 0) continue;
        if (days.includes(weekdayOf(candidate))) return candidate;
      }
      return addDays(start, 7 * interval);
    }
    case "MONTHLY":
      return addMonthsAnchored(start, interval, rule.anchorDay);
    case "YEARLY":
      return addMonthsAnchored(start, 12 * interval, rule.anchorDay);
  }
}

export function canContinue(
  nextStart: ISODate,
  rule: Pick<RecurrenceDTO, "endDate" | "count" | "occurrenceIndex">,
  nextIndex: number,
) {
  if (rule.endDate && nextStart > rule.endDate) return false;
  if (rule.count && nextIndex > rule.count) return false;
  return true;
}

/** Future virtual occurrences (excluding the current one) within [from, to]. */
export function projectOccurrences(
  start: ISODate,
  due: ISODate,
  rule: RecurrenceDTO,
  from: ISODate,
  to: ISODate,
  limit = 400,
): { startDate: ISODate; dueDate: ISODate; index: number }[] {
  const duration = diffDays(start, due);
  const out: { startDate: ISODate; dueDate: ISODate; index: number }[] = [];
  let cur = start;
  let index = rule.occurrenceIndex;
  for (let i = 0; i < limit; i++) {
    const next = nextOccurrenceStart(cur, rule);
    index++;
    if (!canContinue(next, rule, index)) break;
    if (next > to) break;
    const nextDue = addDays(next, duration);
    if (nextDue >= from) out.push({ startDate: next, dueDate: nextDue, index });
    cur = next;
  }
  return out;
}

export function describeRecurrence(rule: RecurrenceDTO | null): string {
  if (!rule) return "Does not repeat";
  const n = rule.interval;
  const unit = { DAILY: "day", WEEKLY: "week", MONTHLY: "month", YEARLY: "year" }[rule.frequency];
  let s = n === 1 ? `Every ${unit}` : `Every ${n} ${unit}s`;
  if (rule.frequency === "WEEKLY" && rule.daysOfWeek.length) {
    const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    s += ` on ${[...rule.daysOfWeek].sort().map((d) => names[d]).join(", ")}`;
  }
  if (rule.endDate) s += ` until ${rule.endDate}`;
  if (rule.count) s += `, ${rule.count} times`;
  return s;
}
