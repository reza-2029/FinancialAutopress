import type { SupabaseClient } from "@supabase/supabase-js";
import { etDate } from "./market-hours";
import type { History, WatchlistEntry } from "./types";

interface EventRow {
  symbol: string | null;
  sector: string | null;
  asset_class: string | null;
  created_at: string;
  status: string;
  is_exploration: boolean | null;
}

interface ObsRow {
  symbol: string;
  ts: string;
  price: number;
  percent_change: number;
}

const DAY_MS = 86_400_000;

/**
 * Everything the scorer and suppressor need about the past, loaded in TWO
 * queries for the whole watchlist rather than a few per symbol. At ~35 symbols
 * the per-symbol version would be ~100 round trips per poll.
 */
export interface TriggerContext {
  /** `percentChange` is needed to know which direction the streak is counting. */
  historyFor(w: WatchlistEntry, percentChange: number): History;
  weeklyChangeFor(symbol: string, currentPrice: number): number | null;
  /**
   * The most recent stored value for a symbol. Prediction markets need it
   * because Polymarket reports no change of its own.
   */
  lastPriceFor(symbol: string): number | null;
  /**
   * Called after an event fires, so the caps AND the dedup maps see it within
   * the same poll. Without this a single sweep would happily fire NVDA and AMD
   * together — exactly what sector dedup exists to prevent — because every
   * symbol read the same stale snapshot.
   */
  noteFired(w: WatchlistEntry, at: Date, wasExploration?: boolean): void;
  readonly firedToday: number;
  readonly unpublishedCount: number;
  readonly exploredThisWeek: number;
}

export async function loadContext(
  sb: SupabaseClient,
  now: Date = new Date(),
): Promise<TriggerContext> {
  const since30 = new Date(now.getTime() - 30 * DAY_MS).toISOString();
  const since12 = new Date(now.getTime() - 12 * DAY_MS).toISOString();

  const [eventsRes, obsRes] = await Promise.all([
    sb
      .from("events")
      .select("symbol, sector, asset_class, created_at, status, is_exploration")
      .gte("created_at", since30)
      .order("created_at", { ascending: false }),
    sb
      .from("observations")
      .select("symbol, ts, price, percent_change")
      .gte("ts", since12)
      .order("ts", { ascending: false }),
  ]);

  if (eventsRes.error) throw new Error(`events query: ${eventsRes.error.message}`);
  if (obsRes.error) throw new Error(`observations query: ${obsRes.error.message}`);

  const events = (eventsRes.data ?? []) as EventRow[];
  const observations = (obsRes.data ?? []) as ObsRow[];

  const today = etDate(now);

  // Mutable: a single sweep can fire more than once, and each must be visible
  // to the caps before the next symbol is evaluated.
  let firedToday = events.filter((e) => etDate(new Date(e.created_at)) === today).length;

  // "In flight" deliberately includes `new`: an unclaimed backlog is still work
  // we have committed to, and the concurrency cap is a money guard.
  let unpublishedCount = events.filter((e) =>
    ["new", "claimed", "surveying"].includes(e.status),
  ).length;

  // Rolling 7 days, not calendar week: a Sunday-night budget reset would let
  // two exploration surveys fire within hours of each other.
  const weekAgo = now.getTime() - 7 * DAY_MS;
  let exploredThisWeek = events.filter(
    (e) => e.is_exploration && new Date(e.created_at).getTime() >= weekAgo,
  ).length;

  // Rows arrive newest-first, so the first hit per key is the most recent.
  const lastBySymbol = new Map<string, Date>();
  const lastByClass = new Map<string, Date>();
  const lastBySector = new Map<string, Date>();
  for (const e of events) {
    const at = new Date(e.created_at);
    if (e.symbol && !lastBySymbol.has(e.symbol)) lastBySymbol.set(e.symbol, at);
    if (e.asset_class && !lastByClass.has(e.asset_class)) lastByClass.set(e.asset_class, at);
    if (e.sector && !lastBySector.has(e.sector)) lastBySector.set(e.sector, at);
  }

  // One row per symbol per ET date — the last observation of each session.
  // Sigma and the day-N streak must both be computed from daily closes, never
  // from intraday rows, or the measured volatility comes out far too small.
  const dailyBySymbol = new Map<string, Map<string, number>>();
  const oldestWithin7 = new Map<string, number>();
  const latestPrice = new Map<string, number>();
  const sevenDaysAgo = now.getTime() - 7 * DAY_MS;

  for (const o of observations) {
    const ts = new Date(o.ts);
    const date = etDate(ts);
    let perDate = dailyBySymbol.get(o.symbol);
    if (!perDate) {
      perDate = new Map();
      dailyBySymbol.set(o.symbol, perDate);
    }
    if (!perDate.has(date)) perDate.set(date, o.percent_change);
    if (ts.getTime() >= sevenDaysAgo) oldestWithin7.set(o.symbol, o.price);
    // Rows arrive newest-first, so the first hit per symbol is the latest.
    if (!latestPrice.has(o.symbol)) latestPrice.set(o.symbol, o.price);
  }

  function consecutiveDaysMoving(symbol: string, currentSign: number): number {
    const perDate = dailyBySymbol.get(symbol);
    if (!perDate || currentSign === 0) return 0;

    const priorDates = [...perDate.keys()].sort().reverse().filter((d) => d !== today);
    let streak = 0;
    for (const d of priorDates) {
      const change = perDate.get(d) ?? 0;
      if (Math.sign(change) === currentSign && change !== 0) streak += 1;
      else break;
    }
    return streak;
  }

  return {
    get firedToday() {
      return firedToday;
    },
    get unpublishedCount() {
      return unpublishedCount;
    },
    get exploredThisWeek() {
      return exploredThisWeek;
    },

    noteFired(w: WatchlistEntry, at: Date, wasExploration = false) {
      firedToday += 1;
      unpublishedCount += 1;
      if (wasExploration) exploredThisWeek += 1;
      lastBySymbol.set(w.symbol, at);
      lastByClass.set(w.assetClass, at);
      if (w.sector) lastBySector.set(w.sector, at);
    },

    historyFor(w: WatchlistEntry, percentChange: number): History {
      const lastEvent = lastBySymbol.get(w.symbol) ?? null;
      return {
        consecutiveDaysMoving: consecutiveDaysMoving(w.symbol, Math.sign(percentChange)),
        daysSinceLastSurvey: lastEvent
          ? Math.floor((now.getTime() - lastEvent.getTime()) / DAY_MS)
          : null,
        lastEventAtForSymbol: lastEvent,
        lastEventAtForClass: lastByClass.get(w.assetClass) ?? null,
        lastEventAtForSector: w.sector ? (lastBySector.get(w.sector) ?? null) : null,
        firedToday,
        unpublishedCount,
        exploredThisWeek,
      };
    },

    lastPriceFor(symbol: string): number | null {
      return latestPrice.get(symbol) ?? null;
    },

    weeklyChangeFor(symbol: string, currentPrice: number): number | null {
      const then = oldestWithin7.get(symbol);
      if (!then || then === 0) return null;
      return ((currentPrice - then) / then) * 100;
    },
  };
}
