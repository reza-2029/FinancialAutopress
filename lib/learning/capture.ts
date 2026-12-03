/**
 * The one call that closes the loop: grade a finished survey and store it.
 *
 * Isolated behind its own try/catch wherever it is used. The learner is an
 * improvement to future scoring, never a reason an article fails to publish —
 * by the time this runs the money is already spent and the story is written.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseResults } from "./parse-results";
import { saveYield } from "./store";
import { storyYield, type YieldResult } from "./yield";

export interface CaptureInput {
  eventId: string | null;
  surveyId: string | null;
  resultsText: string;
  isSimulated?: boolean;
}

/**
 * Returns the grade, or null if it could not be computed. Never throws.
 */
export async function captureYield(
  sb: SupabaseClient,
  input: CaptureInput,
): Promise<YieldResult | null> {
  try {
    const parsed = parseResults(input.resultsText);
    if (parsed.questions.length === 0) {
      console.warn("learner: no questions parsed from results; nothing to grade");
      return null;
    }

    const result = storyYield(parsed);

    // Whether this was an exploration event is a property of the event, not of
    // the results, so read it back rather than guessing.
    let isExploration = false;
    if (input.eventId) {
      const { data } = await sb
        .from("events")
        .select("is_exploration")
        .eq("id", input.eventId)
        .maybeSingle();
      isExploration = Boolean((data as { is_exploration?: boolean } | null)?.is_exploration);
    }

    await saveYield(sb, {
      eventId: input.eventId,
      surveyId: input.surveyId,
      result,
      isExploration,
      isSimulated: input.isSimulated ?? false,
      notes:
        result.cohortGap === null
          ? "no usable crosstab in the results; cohort gap not measured"
          : null,
    });

    return result;
  } catch (err) {
    console.warn(`learner: yield capture failed (${err instanceof Error ? err.message : err})`);
    return null;
  }
}
