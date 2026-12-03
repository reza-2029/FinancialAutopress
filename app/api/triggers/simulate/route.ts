import { guard } from "@/lib/guard";
import { loadContext } from "@/lib/triggers/context";
import { evaluate } from "@/lib/triggers/pipeline";
import { loadSymbol } from "@/lib/triggers/watchlist";
import { serviceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

interface Body {
  symbol?: string;
  percentChange?: number;
  price?: number;
}

/**
 * Manual trigger for the live demo.
 *
 * It runs the IDENTICAL path as the hourly poller — same scorer, same
 * suppression chain, same writes — so it is not a parallel fake. The only two
 * differences, both deliberate:
 *
 *   1. the market-hours gate is bypassed, so a demo works at any hour;
 *   2. nothing is written to `observations`, so a synthetic price never
 *      pollutes the nightly sigma recompute.
 */
export async function POST(req: Request) {
  // Creating an event is free, but every event the pipeline then picks up costs
  // ~$2.50. Guarded in production for that reason, not for the write itself.
  const auth = await guard(req);
  if (!auth.ok) {
    return Response.json({ error: auth.message }, { status: auth.status });
  }

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return Response.json({ error: "body must be JSON" }, { status: 400 });
  }

  const symbol = body.symbol?.toUpperCase();
  const percentChange = body.percentChange;

  if (!symbol || typeof percentChange !== "number" || !Number.isFinite(percentChange)) {
    return Response.json(
      {
        error: "symbol (string) and percentChange (number) are required",
        example: { symbol: "NVDA", percentChange: -9.1 },
      },
      { status: 400 },
    );
  }

  const sb = serviceClient();
  const w = await loadSymbol(sb, symbol);
  if (!w) {
    return Response.json(
      { error: `${symbol} is not on the watchlist`, hint: "run `npm run seed`" },
      { status: 404 },
    );
  }

  const now = new Date();
  const price = body.price ?? 100;
  const prevClose = price / (1 + percentChange / 100);

  const ctx = await loadContext(sb, now);

  const result = await evaluate(
    sb,
    { symbol, ts: now, price, percentChange, prevClose, source: "simulated" },
    w,
    ctx,
    { now, isSimulated: true, bypassMarketHours: true, persist: false },
  );

  return Response.json({
    ok: true,
    simulated: true,
    symbol: result.symbol,
    kind: result.scored.kind,
    score: result.scored.score,
    sigma: result.scored.sigma,
    components: result.scored.components,
    fired: !result.suppression.suppressed,
    suppressedBy: result.suppression.reason ?? null,
    eventId: result.eventId,
  });
}
