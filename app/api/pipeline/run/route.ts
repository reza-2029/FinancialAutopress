import { guard } from "@/lib/guard";
import { runPipeline } from "@/lib/newsroom/pipeline";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * One turn of the autonomous loop: commission any new trigger event, then try
 * to publish one survey whose responses have landed.
 *
 * Open by default because this is a localhost prototype, but it SPENDS MONEY
 * (~$1.00 to field a story, $0.50 per results attempt, ~2c to Anthropic). Set
 * PIPELINE_REQUIRE_SECRET=1 before exposing it anywhere, and it will demand the
 * same bearer token as the cron routes.
 */
export async function POST(req: Request) {
  const auth = guard(req);
  if (!auth.ok) {
    return Response.json({ error: auth.message }, { status: auth.status });
  }

  try {
    const result = await runPipeline();
    return Response.json({ ok: true, ...result });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
