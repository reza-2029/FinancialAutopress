import type { SupabaseClient } from "@supabase/supabase-js";
import type { TriggerContext } from "./context";
import {
  emitEvent,
  persistObservation,
  recordCandidate,
  shouldRecordCandidate,
} from "./emit";
import { inertSalienceModel, type SalienceModel } from "@/lib/learning/salience";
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
  /**
   * The yield learner. Omitted, the scorer uses the hand-set tiers alone.
   * Loaded once per sweep by the caller, not once per symbol.
   */
  model?: SalienceModel;
  /**
   * Allow the exploration slot to fire a sub-threshold event. Off by default,
   * and off for the simulate endpoint — a demo should show the real threshold
   * doing its job, not a coin flip.
   */
  allowExploration?: boolean;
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
  const scored = scoreEvent(o, w, history, { model: opts.model ?? inertSalienceModel });
  const suppression = suppress(o, w, history, scored, {
    now,
    bypassMarketHours: opts.bypassMarketHours ?? false,
    ...(opts.allowExploration ? { explorationRoll: Math.random() } : {}),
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

  const isExploration = suppression.isExploration ?? false;
  const eventId = await emitEvent(sb, o, w, scored, isSimulated, isExploration);
  ctx.noteFired(w, now, isExploration);

  return { symbol: w.symbol, scored, suppression, eventId };
}
