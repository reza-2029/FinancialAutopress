import type { SupabaseClient } from "@supabase/supabase-js";
import type { TriggerContext } from "./context";
import {
  emitEvent,
  persistObservation,
  recordCandidate,
  shouldRecordCandidate,
} from "./emit";
import { defaultConfig } from "./config";
import { scoreEvent } from "./score";
import { suppress } from "./suppress";
import type {
  Observation,
  Scored,
  SuppressionResult,
  WatchlistEntry,
} from "./types";

export interface EvaluateResult {
  symbol: string;
  scored: Scored;
  suppression: SuppressionResult;
  eventId: string | null;
}

export interface EvaluateOptions {
  now?: Date;
  /** Provenance label only — recorded, never used for gating. */
  isSimulated?: boolean;
  /** Skip the market-hours gate (simulate endpoint, or `poll --force`). */
  bypassMarketHours?: boolean;
  /** False for backtests, which must never write observations. */
  persist?: boolean;
}

/**
 * THE single path from an observation to a decision.
 *
 * The hourly poller and the simulate endpoint both call this. That is the whole
 * reason the demo is honest: the manual trigger is not a parallel fake, it runs
 * the same scoring, the same suppression chain and the same writes.
 */
export async function evaluate(
  sb: SupabaseClient,
  observation: Observation,
  w: WatchlistEntry,
  ctx: TriggerContext,
  opts: EvaluateOptions = {},
): Promise<EvaluateResult> {
  const now = opts.now ?? new Date();
  const isSimulated = opts.isSimulated ?? false;
  const persist = opts.persist ?? true;

  // Commodities score on the week as well as the day, so enrich before scoring.
  const o: Observation =
    w.assetClass === "commodity"
      ? {
          ...observation,
          weeklyPercentChange:
            observation.weeklyPercentChange ??
            ctx.weeklyChangeFor(w.symbol, observation.price),
        }
      : observation;

  if (persist) await persistObservation(sb, o);

  const history = ctx.historyFor(w, o.percentChange);
  const scored = scoreEvent(o, w, history);
  const suppression = suppress(o, w, history, scored, {
    now,
    bypassMarketHours: opts.bypassMarketHours ?? false,
  });

  if (
    shouldRecordCandidate(
      scored.score,
      defaultConfig.scoreThreshold,
      suppression.reason,
      !suppression.suppressed,
    )
  ) {
    await recordCandidate(sb, o, w, scored, suppression, isSimulated);
  }

  if (suppression.suppressed) {
    return { symbol: w.symbol, scored, suppression, eventId: null };
  }

  const eventId = await emitEvent(sb, o, w, scored, isSimulated);
  ctx.noteFired(w, now);

  return { symbol: w.symbol, scored, suppression, eventId };
}
