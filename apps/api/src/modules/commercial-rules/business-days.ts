import type { BusinessCalendarV1 } from "@melp/contracts";

const DAY_MS = 86_400_000;

/** A calendar date with no time zone: year, month 1-12, day 1-31. */
interface CivilDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

const iso = (d: CivilDate) =>
  `${String(d.year).padStart(4, "0")}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;

/** The next calendar date. Date.UTC normalizes month and year overflow. */
function nextDate(d: CivilDate): CivilDate {
  const next = new Date(Date.UTC(d.year, d.month - 1, d.day) + DAY_MS);
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() };
}

/** 0 Sunday … 6 Saturday, for a calendar date. */
const weekday = (d: CivilDate) => new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay();

/** The calendar date `at` falls on in `timeZone`. */
function dateIn(at: Date, timeZone: string): CivilDate {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(at);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: part("year"), month: part("month"), day: part("day") };
}

/** How far `timeZone`'s wall clock is ahead of UTC at `at`, in milliseconds. */
function offsetAt(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(at);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const wall = Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second"));
  return wall - Math.floor(at.getTime() / 1000) * 1000;
}

/** The instant a calendar date starts (local midnight) in `timeZone`, correct across offset changes. */
function startOf(d: CivilDate, timeZone: string): Date {
  const guess = Date.UTC(d.year, d.month - 1, d.day);
  const first = guess - offsetAt(new Date(guess), timeZone);
  return new Date(guess - offsetAt(new Date(first), timeZone));
}

/**
 * When a review counted in business days is due: the end of the `days`-th
 * business day after the day `from` falls on, in the calendar's time zone
 * (so the instant the following day starts). Weekend days and holidays are
 * skipped. The calendar and the number of days come from approved rule
 * versions; this function supplies neither.
 */
export function businessDaysDue(from: Date, days: number, calendar: BusinessCalendarV1): Date {
  if (!Number.isInteger(days) || days < 1) throw new RangeError("days must be a positive integer");
  const weekend = new Set(calendar.weekendDays);
  if (weekend.size === 7) throw new RangeError("a business calendar needs at least one working weekday");
  const holidays = new Set(calendar.holidays);
  let date = dateIn(from, calendar.timeZone);
  let counted = 0;
  while (counted < days) {
    date = nextDate(date);
    if (!weekend.has(weekday(date)) && !holidays.has(iso(date))) counted += 1;
  }
  return startOf(nextDate(date), calendar.timeZone);
}

/** `days` whole days after `from`: protection and its extensions are counted in calendar days. */
export function addDays(from: Date, days: number): Date {
  return new Date(from.getTime() + days * DAY_MS);
}
