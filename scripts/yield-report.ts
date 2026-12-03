/**
 * What the newspaper has learned so far.
 *
 *   npm run yield
 *   npm run yield -- --grade <event-id>   # grade a stored survey after the fact
 *
 * Prints every graded story, then the salience adjustment the scorer would
 * currently apply to each watchlist entry. The point is that the learning is
 * legible: you can see what moved, by how much, and on how much evidence.
 */
import "./load-env";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { loadSalienceModel } from "../lib/learning/store";
import { loadWatchlist } from "../lib/triggers/watchlist";

function sb(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false } },
  );
}

const pad = (s: string | number, n: number) => String(s).padEnd(n);
const num = (x: unknown, places = 2) =>
  x === null || x === undefined ? "—" : Number(x).toFixed(places);

interface Row {
  computed_at: string;
  dispersion: number | null;
  cohort_gap: number | null;
  engagement: number | null;
  yield: number;
  terms_present: string[];
  entrants: number | null;
  is_exploration: boolean;
  events: { symbol: string | null; sector: string | null; score: number } | null;
}

async function main() {
  const client = sb();
  const now = new Date();

  const { data, error } = await client
    .from("story_yield")
    .select(
      "computed_at, dispersion, cohort_gap, engagement, yield, terms_present, entrants, is_exploration, events(symbol, sector, score)",
    )
    .order("computed_at", { ascending: false })
    .limit(50);

  if (error) {
    console.error(`story_yield query failed: ${error.message}`);
    console.error("Has migration 0005_story_yield.sql been applied?");
    process.exit(1);
  }

  const rows = (data ?? []) as unknown as Row[];

  console.log("\nGRADED STORIES\n");
  if (rows.length === 0) {
    console.log("  none yet — a story is graded when its article publishes");
  } else {
    console.log(
      `  ${pad("when", 12)}${pad("symbol", 9)}${pad("score", 7)}${pad("yield", 7)}` +
        `${pad("disp", 7)}${pad("cohort", 8)}${pad("engage", 8)}${pad("n", 5)}note`,
    );
    console.log(`  ${"-".repeat(74)}`);
    for (const r of rows) {
      const note = [
        r.is_exploration ? "EXPLORATION" : "",
        r.cohort_gap === null ? "no crosstab" : "",
      ]
        .filter(Boolean)
        .join(", ");
      console.log(
        `  ${pad(r.computed_at.slice(0, 10), 12)}${pad(r.events?.symbol ?? "—", 9)}` +
          `${pad(num(r.events?.score, 1), 7)}${pad(num(r.yield), 7)}` +
          `${pad(num(r.dispersion), 7)}${pad(num(r.cohort_gap), 8)}` +
          `${pad(num(r.engagement), 8)}${pad(r.entrants ?? "—", 5)}${note}`,
      );
    }
  }

  const model = await loadSalienceModel(client, now);
  console.log(
    `\nMODEL   ${model.effectiveN} effective observations ` +
      `(${model.explorationN} from the exploration slot), ` +
      `global mean yield ${model.globalMean}`,
  );

  if (model.effectiveN === 0) {
    console.log("        inert — the scorer is using the hand-set tiers alone\n");
    return;
  }

  const watchlist = await loadWatchlist(client);
  const adjusted = watchlist
    .map((w) => ({
      symbol: w.symbol,
      tier: w.tier,
      est: model.estimateFor(w.symbol, w.sector, w.assetClass),
      adj: model.adjustmentFor(w.symbol, w.sector, w.assetClass),
    }))
    .filter((a) => Math.abs(a.adj) >= 0.1)
    .sort((a, b) => b.adj - a.adj);

  console.log("\nLEARNED SALIENCE (points added to the hand-set tier prior)\n");
  if (adjusted.length === 0) {
    console.log("  nothing has moved yet — not enough evidence on any symbol\n");
    return;
  }
  for (const a of adjusted) {
    const bar =
      a.adj >= 0 ? "+".repeat(Math.round(a.adj)) : "-".repeat(Math.round(-a.adj));
    console.log(
      `  ${pad(a.symbol, 8)}tier ${a.tier}   est ${num(a.est, 3)}   ` +
        `${a.adj >= 0 ? "+" : ""}${a.adj.toFixed(1)}  ${bar}`,
    );
  }
  console.log();
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
