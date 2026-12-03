/**
 * Reading and writing the feedback loop's two halves: the yield rows that come
 * back from surveys, and the model the scorer reads before the next sweep.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buildSalienceModel,
  defaultLearnerConfig,
  inertSalienceModel,
  type SalienceModel,
  type YieldObservation,
} from "./salience";
import type { YieldResult } from "./yield";

/** How far back the learner looks. Beyond ~6 half-lives the weight is noise. */
const LOOKBACK_DAYS = 270;

export async function saveYield(
  sb: SupabaseClient,
  input: {
    eventId: string | null;
    surveyId: string | null;
    result: YieldResult;
    isExploration: boolean;
    isSimulated: boolean;
    notes?: string | null;
  },
): Promise<void> {
  const { result: y } = input;
  const { error } = await sb.from("story_yield").insert({
    event_id: input.eventId,
    survey_id: input.surveyId,
    dispersion: y.dispersion,
    cohort_gap: y.cohortGap,
    engagement: y.engagement,
    yield: y.yield,
    terms_present: y.termsPresent,
    entrants: y.entrants,
    completes: y.completes,
    screened_out: y.screenedOut,
    questions_used: y.questionsUsed,
    is_exploration: input.isExploration,
    is_simulated: input.isSimulated,
    notes: input.notes ?? null,
  });
  if (error) throw new Error(`story_yield insert: ${error.message}`);
}

interface YieldRow {
  yield: number | string;
  computed_at: string;
  is_exploration: boolean;
  events: {
    symbol: string | null;
    sector: string | null;
    asset_class: string | null;
  } | null;
}

/**
 * Builds the salience model from stored yield.
 *
 * Deliberately forgiving: if the table is missing (migration not yet applied)
 * or the query fails, it returns the inert model rather than throwing. A broken
 * learner must degrade to "score exactly as the hand-set tiers say" — never to
 * a poll that crashes.
 */
export async function loadSalienceModel(
  sb: SupabaseClient,
  now: Date = new Date(),
): Promise<SalienceModel> {
  const since = new Date(now.getTime() - LOOKBACK_DAYS * 86_400_000).toISOString();

  const { data, error } = await sb
    .from("story_yield")
    .select("yield, computed_at, is_exploration, events(symbol, sector, asset_class)")
    .gte("computed_at", since)
    .order("computed_at", { ascending: false });

  if (error) {
    console.warn(`learner: falling back to hand-set tiers (${error.message})`);
    return inertSalienceModel;
  }

  const observations: YieldObservation[] = ((data ?? []) as unknown as YieldRow[])
    .filter((r) => r.events)
    .map((r) => ({
      symbol: r.events!.symbol,
      sector: r.events!.sector,
      assetClass: r.events!.asset_class,
      yield: Number(r.yield),
      at: new Date(r.computed_at),
      isExploration: r.is_exploration,
    }));

  return buildSalienceModel(observations, now, defaultLearnerConfig);
}
