import { defaultConfig, type TriggerConfig } from "./config";
import { etParts } from "./market-hours";
import { scoreEvent } from "./score";
import { suppress } from "./suppress";
import type { History, Observation, SuppressionReason, WatchlistEntry } from "./types";

/**
 * Threshold tuning without any API calls.
 *
 * Rather than replaying one particular 60 days of history — which answers "what
 * would have happened in October" and is hostage to whether October was calm —
 * this runs a Monte Carlo over each symbol's seeded volatility. That answers the
 * question you actually have: GIVEN these volatilities, how often does this
 * threshold fire? It is also sample-independent and needs no candle endpoint,
 * which is handy since Finnhub's is often paywalled.
 *
 * Modelling note: it assumes a story publishes between sweeps, so the
 * concurrency cap never binds. If your pipeline backs up, the real system is
 * STRICTER than this predicts, never looser.
 */

/** Box-Muller, with a seeded LCG so runs are reproducible. */
function makeRng(seed: number) {
  let s = seed >>> 0;
  const next = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
  return () => {
    const u = Math.max(next(), Number.EPSILON);
    const v = next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
}

/** Walk forward one weekday at a time, at 15:00 ET so the market-hours gate passes. */
function weekdaysFrom(start: Date, count: number): Date[] {
  const out: Date[] = [];
  const cursor = new Date(start);
  while (out.length < count) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const at = new Date(
      Date.UTC(
        cursor.getUTCFullYear(),
        cursor.getUTCMonth(),
        cursor.getUTCDate(),
        20, // 15:00 ET during EST
        0,
      ),
    );
    if (etParts(at).weekday <= 5) out.push(at);
  }
  return out;
}

export interface BacktestResult {
  sessions: number;
  fired: number;
  firedPerWeek: number;
  suppressionTally: Record<string, number>;
  bySymbol: Record<string, number>;
}

export function backtest(
  watchlist: WatchlistEntry[],
  opts: {
    sessions?: number;
    seed?: number;
    config?: TriggerConfig;
  } = {},
): BacktestResult {
  const sessions = opts.sessions ?? 250;
  const cfg = opts.config ?? defaultConfig;
  const rng = makeRng(opts.seed ?? 42);

  const dates = weekdaysFrom(new Date("2026-01-01T00:00:00Z"), sessions);

  const lastBySymbol = new Map<string, Date>();
  const lastByClass = new Map<string, Date>();
  const lastBySector = new Map<string, Date>();
  const streak = new Map<string, { sign: number; days: number }>();
  const lastSurvey = new Map<string, Date>();

  const suppressionTally: Record<string, number> = {};
  const bySymbol: Record<string, number> = {};
  let fired = 0;

  for (const now of dates) {
    // One synthetic daily move per symbol.
    const moves = watchlist.map((w) => ({
      w,
      percentChange: rng() * w.sigma20dPct,
    }));

    // The poll route evaluates biggest move first so the daily cap keeps the
    // best story; mirror that or the backtest understates quality.
    moves.sort((a, b) => Math.abs(b.percentChange) - Math.abs(a.percentChange));

    let firedToday = 0;

    for (const { w, percentChange } of moves) {
      const prior = streak.get(w.symbol);
      const sign = Math.sign(percentChange);
      const consecutiveDaysMoving =
        prior && prior.sign === sign ? prior.days : 0;

      const o: Observation = {
        symbol: w.symbol,
        ts: now,
        price: 100,
        percentChange,
        prevClose: 100 / (1 + percentChange / 100),
        source: "backtest",
        weeklyPercentChange: null,
      };

      const surveyedAt = lastSurvey.get(w.symbol);
      const h: History = {
        consecutiveDaysMoving,
        daysSinceLastSurvey: surveyedAt
          ? Math.floor((now.getTime() - surveyedAt.getTime()) / 86_400_000)
          : null,
        lastEventAtForSymbol: lastBySymbol.get(w.symbol) ?? null,
        lastEventAtForClass: lastByClass.get(w.assetClass) ?? null,
        lastEventAtForSector: w.sector ? (lastBySector.get(w.sector) ?? null) : null,
        // A backtest replays what did happen; it must never invent exploration
        // events, so the budget always reads as already spent.
        exploredThisWeek: Number.POSITIVE_INFINITY,
        firedToday,
        unpublishedCount: 0, // see the modelling note above
      };

      const s = scoreEvent(o, w, h);
      const sup = suppress(o, w, h, s, { now, config: cfg });

      const key: string = sup.suppressed
        ? ((sup.reason ?? "unknown") satisfies SuppressionReason | "unknown")
        : "fired";
      suppressionTally[key] = (suppressionTally[key] ?? 0) + 1;

      if (!sup.suppressed) {
        fired += 1;
        firedToday += 1;
        bySymbol[w.symbol] = (bySymbol[w.symbol] ?? 0) + 1;
        lastBySymbol.set(w.symbol, now);
        lastByClass.set(w.assetClass, now);
        if (w.sector) lastBySector.set(w.sector, now);
        lastSurvey.set(w.symbol, now);
      }

      streak.set(w.symbol, { sign, days: consecutiveDaysMoving + 1 });
    }
  }

  return {
    sessions,
    fired,
    firedPerWeek: Math.round((fired / sessions) * 5 * 10) / 10,
    suppressionTally,
    bySymbol,
  };
}

/** Sweep the threshold so you can pick a cut from data instead of guessing. */
export function sweepThresholds(
  watchlist: WatchlistEntry[],
  thresholds: number[],
  opts: { sessions?: number; seed?: number } = {},
): { threshold: number; firedPerWeek: number; fired: number }[] {
  return thresholds.map((scoreThreshold) => {
    const r = backtest(watchlist, {
      ...opts,
      config: { ...defaultConfig, scoreThreshold },
    });
    return { threshold: scoreThreshold, firedPerWeek: r.firedPerWeek, fired: r.fired };
  });
}
