/**
 * US equity market hours, DST-correct, with no dependencies — Intl does the
 * timezone work so we never hand-roll an EST/EDT offset.
 */

/**
 * US market holidays. Deliberately short: on a holiday Finnhub returns the
 * prior close with `dp` at or near 0, so nothing scores anyway — this list is
 * belt-and-braces, not load-bearing. Add dates as YYYY-MM-DD if you care.
 */
export const MARKET_HOLIDAYS: string[] = [];

interface EtParts {
  weekday: number; // 1 = Monday ... 7 = Sunday
  minutesSinceMidnight: number;
  isoDate: string; // YYYY-MM-DD in ET
}

const WEEKDAYS: Record<string, number> = {
  Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7,
};

export function etParts(now: Date): EtParts {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const get = (type: string) =>
    fmt.formatToParts(now).find((p) => p.type === type)?.value ?? "";

  const hour = Number(get("hour")) % 24; // Intl can emit "24" at midnight
  const minute = Number(get("minute"));

  return {
    weekday: WEEKDAYS[get("weekday")] ?? 0,
    minutesSinceMidnight: hour * 60 + minute,
    isoDate: `${get("year")}-${get("month")}-${get("day")}`,
  };
}

const OPEN = 9 * 60 + 30; // 09:30 ET
const CLOSE = 16 * 60; // 16:00 ET

export function isMarketHours(now: Date = new Date()): boolean {
  const { weekday, minutesSinceMidnight, isoDate } = etParts(now);
  if (weekday > 5) return false;
  if (MARKET_HOLIDAYS.includes(isoDate)) return false;
  return minutesSinceMidnight >= OPEN && minutesSinceMidnight <= CLOSE;
}

/** ET calendar date, used to bucket the daily cap. */
export function etDate(now: Date = new Date()): string {
  return etParts(now).isoDate;
}
