import type { SupabaseClient } from "@supabase/supabase-js";
import { surveyAngle } from "./angle";
import type {
  Observation,
  Scored,
  SuppressionResult,
  WatchlistEntry,
} from "./types";

/**
 * Policy rules mean "this WAS newsworthy, but we held it back" — always the
 * most interesting rows in the table. Structural rules mean "nothing happened",
 * which is 90% of every sweep and worth nothing.
 */
const POLICY_REASONS = new Set([
  "cooldown",
  "class_cooldown",
  "sector_dedup",
  "daily_cap",
  "concurrency",
]);

/**
 * Structural reasons carry no information about newsworthiness. `min_move` and
 * `tier_floor` mean "nothing happened"; `market_hours` means only that you ran
 * the poll at the wrong time, which in production cannot happen because the
 * route returns before evaluating anything.
 */
const STRUCTURAL_REASONS = new Set(["min_move", "tier_floor", "market_hours"]);

/** How far below the cut a near-miss is still worth keeping, for tuning. */
export const NEAR_MISS_BAND = 15;

/**
 * Not every candidate is worth a row. A sweep produces ~41 of them and ~30 say
 * `min_move` — "this symbol didn't move" — which has no diagnostic value and
 * buries the rows that do. Deleting them afterwards is pointless work; the fix
 * is not to write them.
 *
 * Kept: anything that fired, anything a policy rule held back, and near-misses
 * within NEAR_MISS_BAND of the cut (the rows you tune the threshold against).
 */
export function shouldRecordCandidate(
  score: number,
  threshold: number,
  suppressedBy: string | undefined,
  fired: boolean,
): boolean {
  if (fired) return true;
  if (suppressedBy && POLICY_REASONS.has(suppressedBy)) return true;
  if (suppressedBy && STRUCTURAL_REASONS.has(suppressedBy)) return false;
  return score >= threshold - NEAR_MISS_BAND;
}

/** Recorded when shouldRecordCandidate says it is worth keeping. */
export async function recordCandidate(
  sb: SupabaseClient,
  o: Observation,
  w: WatchlistEntry,
  s: Scored,
  sup: SuppressionResult,
  isSimulated: boolean,
): Promise<void> {
  const { error } = await sb.from("candidate_events").insert({
    symbol: w.symbol,
    kind: s.kind,
    score: s.score,
    components: s.components,
    percent_change: o.percentChange,
    sigma: s.sigma,
    fired: !sup.suppressed,
    suppressed_by: sup.reason ?? null,
    is_simulated: isSimulated,
  });
  if (error) throw new Error(`candidate_events insert: ${error.message}`);
}

/** The handoff row. Returns the new event id. */
export async function emitEvent(
  sb: SupabaseClient,
  o: Observation,
  w: WatchlistEntry,
  s: Scored,
  isSimulated: boolean,
  isExploration = false,
): Promise<string> {
  const { data, error } = await sb
    .from("events")
    .insert({
      kind: s.kind,
      symbol: w.symbol,
      company_name: w.name,
      sector: w.sector,
      asset_class: w.assetClass,
      percent_change: o.percentChange,
      sigma: s.sigma,
      direction: o.percentChange < 0 ? "drop" : "spike",
      score: s.score,
      context: {
        price: o.price,
        prev_close: o.prevClose,
        weekly_percent_change: o.weeklyPercentChange ?? null,
        tier: w.tier,
        sigma_20d_pct: w.sigma20dPct,
        score_components: s.components,
        observed_at: o.ts.toISOString(),
        source: o.source,
      },
      survey_angle: surveyAngle(o, w, s.kind, s.sigma),
      status: "new",
      is_simulated: isSimulated,
      is_exploration: isExploration,
    })
    .select("id")
    .single();

  if (error) throw new Error(`events insert: ${error.message}`);
  return (data as { id: string }).id;
}

export async function persistObservation(
  sb: SupabaseClient,
  o: Observation,
): Promise<void> {
  const { error } = await sb.from("observations").insert({
    symbol: o.symbol,
    ts: o.ts.toISOString(),
    price: o.price,
    percent_change: o.percentChange,
    prev_close: o.prevClose,
    source: o.source,
  });
  if (error) throw new Error(`observations insert: ${error.message}`);
}
