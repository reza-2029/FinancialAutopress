/**
 * Runs the nightly housekeeping locally, bypassing HTTP and the cron secret:
 * sigma recompute, then collapse past sessions to one observation per symbol.
 *
 *   npm run nightly
 */
import "./load-env";
import { createClient } from "@supabase/supabase-js";
import { pruneIntradayObservations } from "../lib/triggers/prune";
import { recomputeSigma } from "../lib/triggers/sigma";

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local.");
    process.exit(1);
  }

  const sb = createClient(url, key, { auth: { persistSession: false } });
  const now = new Date();

  const before = await sb
    .from("observations")
    .select("*", { count: "exact", head: true });
  console.log(`observations before: ${before.count}`);

  const sigma = await recomputeSigma(sb, now);
  const applied = sigma.filter((s) => s.applied);
  console.log(
    `\nsigma: ${applied.length} updated, ${sigma.length - applied.length} kept at seeded values`,
  );
  if (sigma.length && applied.length === 0) {
    console.log(`  (expected early on — needs 10 sessions, you have ${sigma[0].sessions})`);
  }

  const pruned = await pruneIntradayObservations(sb, now);
  console.log(
    `\nprune: scanned ${pruned.scanned}, kept ${pruned.kept} (one per symbol per session), deleted ${pruned.deleted}`,
  );

  const after = await sb
    .from("observations")
    .select("*", { count: "exact", head: true });
  console.log(`\nobservations after: ${after.count}`);
}

main();
