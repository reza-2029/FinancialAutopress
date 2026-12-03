import { guard } from "@/lib/guard";
import { runPipeline } from "@/lib/newsroom/pipeline";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * One turn of the autonomous loop: commission any new trigger event, then try
 * to publish one survey whose responses have landed.
 *
 * It SPENDS MONEY (~$1.00 to field a story, $0.50 per results attempt, ~2c to
 * Anthropic), so it is never open: the scheduled job presents CRON_SECRET and
 * the admin panel presents a signed-in admin session (see lib/guard.ts).
 */
export async function POST(req: Request) {
  const auth = await guard(req);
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
