import { defaultConfig, type TriggerConfig } from "./config";
import { isMarketHours } from "./market-hours";
import type {
  History,
  Observation,
  Scored,
  SuppressionResult,
  WatchlistEntry,
} from "./types";

const HOUR_MS = 3_600_000;

function hoursSince(then: Date | null, now: Date): number {
  if (!then) return Number.POSITIVE_INFINITY;
  return (now.getTime() - then.getTime()) / HOUR_MS;
}

export interface SuppressOptions {
  now?: Date;
  /**
   * Skip the market-hours gate. Set by the simulate endpoint (so demos work at
   * any hour) and by `npm run poll -- --force`. Deliberately separate from
   * `isSimulated`, which is only a provenance label — whether an event is
   * marked synthetic should not decide whether a rule applies.
   */
  bypassMarketHours?: boolean;
  config?: TriggerConfig;
  /**
   * A uniform draw in [0,1) deciding whether a sub-threshold candidate is
   * explored. Injected rather than drawn here so the function stays pure and
   * the tests stay deterministic; the poller passes Math.random().
   *
   * Omitted, no exploration happens — a backtest replaying history must not
   * invent events that never fired.
   */
  explorationRoll?: number;
}

/**
 * The part that makes the system usable rather than annoying. Checked in order,
 * cheapest and most structural first; the first hit wins and is recorded, so
 * `candidate_events.suppressed_by` always tells you exactly why nothing fired.
 */
export function suppress(
  o: Observation,
  w: WatchlistEntry,
  h: History,
  s: Scored,
  opts: SuppressOptions = {},
): SuppressionResult {
  const now = opts.now ?? new Date();
  const cfg = opts.config ?? defaultConfig;
  const hit = (reason: SuppressionResult["reason"]) => ({
    suppressed: true,
    reason,
  });

  // 1. Never survey at 3am, and never read a gap-open as an intraday move.
  if (!opts.bypassMarketHours && !isMarketHours(now)) return hit("market_hours");

  // 2. A low-vol name can clear a sigma gate on a trivial move. Floor it.
  const absMove = Math.abs(o.percentChange);
  const floor =
    w.assetClass === "prediction"
      ? cfg.minMovePctPrediction
      : w.assetClass === "index" || w.assetClass === "volatility"
        ? cfg.minMovePctIndex
        : cfg.minMovePctEquity;
  if (absMove < floor) return hit("min_move");

  // 3. Illiquid tail names never carry a story on their own. This is also the
  //    ethics rule: we do not publish survey sentiment about thin tickers.
  if (w.tier > cfg.minTier) return hit("tier_floor");

  // 4. Not newsworthy enough — unless this is the exploration slot.
  //
  //    The learner only ever observes events this threshold already approved,
  //    so it can never discover that a topic it keeps suppressing would have
  //    produced a good story. The training set is censored by the very rule it
  //    exists to improve. One survey a week fired from just below the cut is
  //    the fix: unbiased evidence, bounded spend.
  let isExploration = false;
  if (s.score < cfg.scoreThreshold) {
    const eligible =
      cfg.learningEnabled &&
      opts.explorationRoll !== undefined &&
      cfg.explorationPerWeek > 0 &&
      h.exploredThisWeek < cfg.explorationPerWeek &&
      s.score >= cfg.explorationFloor &&
      opts.explorationRoll < cfg.explorationRate;
    if (!eligible) return hit("below_threshold");
    isExploration = true;
  }

  // 5. One story per symbol per cooldown — otherwise a three-day selloff
  //    fires three near-identical surveys.
  if (hoursSince(h.lastEventAtForSymbol, now) < cfg.cooldownHoursSymbol) {
    return hit("cooldown");
  }

  // 6. One macro/index/commodity story at a time; they are broad by nature.
  if (
    w.assetClass !== "equity" &&
    hoursSince(h.lastEventAtForClass, now) < cfg.cooldownHoursClass
  ) {
    return hit("class_cooldown");
  }

  // 7. NVDA -6%, AMD -5% and SOXX -4% on one afternoon is ONE story. Without
  //    this we pay three times to publish it.
  if (
    w.sector &&
    hoursSince(h.lastEventAtForSector, now) < cfg.cooldownHoursSector
  ) {
    return hit("sector_dedup");
  }

  // 8 & 9. The two money guards. Set both to 1 before a demo.
  if (h.firedToday >= cfg.dailyCap) return hit("daily_cap");
  if (h.unpublishedCount >= cfg.concurrencyCap) return hit("concurrency");

  return { suppressed: false, isExploration };
}
