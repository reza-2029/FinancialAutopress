import { denied } from "@/lib/guard";
import { MAX_RESULTS_ATTEMPTS, MIN_WAIT_MINUTES, RECIPIENTS } from "@/lib/newsroom/config";
import { serviceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/** Everything the newsroom page needs to show where each story stands. */
export async function GET(req: Request) {
  const no = await denied(req);
  if (no) return no;
  try {
    const sb = serviceClient();

    const [events, surveys, articles] = await Promise.all([
      sb
        .from("events")
        .select("id, created_at, kind, symbol, company_name, percent_change, sigma, score, status, survey_angle, is_simulated")
        .order("created_at", { ascending: false })
        .limit(15),
      sb
        .from("manual_surveys")
        .select("id, event_id, question, sent, sent_at, results_at, results_attempts, spent_usd, error, public_url")
        .not("event_id", "is", null)
        .order("created_at", { ascending: false })
        .limit(15),
      sb
        .from("bellwether_articles")
        .select("id, event_id, headline, created_at")
        .order("created_at", { ascending: false })
        .limit(15),
    ]);

    return Response.json({
      config: {
        // Admin sessions authorise the buttons, so they are never disabled.
        guarded: false,
        recipients: RECIPIENTS,
        minWaitMinutes: MIN_WAIT_MINUTES,
        maxResultsAttempts: MAX_RESULTS_ATTEMPTS,
      },
      events: events.data ?? [],
      surveys: surveys.data ?? [],
      articles: articles.data ?? [],
      errors: [events.error, surveys.error, articles.error]
        .filter(Boolean)
        .map((e) => e?.message),
    });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
