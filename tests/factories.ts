import type { History, Observation, WatchlistEntry } from "../lib/triggers/types";

export function watch(over: Partial<WatchlistEntry> = {}): WatchlistEntry {
  return {
    symbol: "NVDA",
    name: "NVIDIA",
    sector: "Technology",
    assetClass: "equity",
    tier: 1,
    sigma20dPct: 2.0,
    ...over,
  };
}

export function obs(over: Partial<Observation> = {}): Observation {
  return {
    symbol: "NVDA",
    ts: new Date("2026-12-02T16:00:00Z"),
    price: 100,
    percentChange: -6.0,
    prevClose: 106.38,
    source: "test",
    ...over,
  };
}

export function hist(over: Partial<History> = {}): History {
  return {
    consecutiveDaysMoving: 0,
    daysSinceLastSurvey: null,
    lastEventAtForSymbol: null,
    lastEventAtForClass: null,
    lastEventAtForSector: null,
    firedToday: 0,
    unpublishedCount: 0,
    exploredThisWeek: 0,
    ...over,
  };
}
