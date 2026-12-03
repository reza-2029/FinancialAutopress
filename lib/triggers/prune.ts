import type { SupabaseClient } from "@supabase/supabase-js";
import { etDate } from "./market-hours";

const PAGE = 1000;

export interface PruneResult {
  scanned: number;
  kept: number;
  deleted: number;
}

/**
 * Collapse each trading session down to one observation per symbol.
 *
 * We poll hourly but every consumer — the sigma recompute, the day-N streak,
 * the commodity weekly move — only ever uses one row per symbol per ET date.
 * So ~7 of every 8 rows are discarded at read time, and this deletes them.
 *
 * THE ROW IT KEEPS MATTERS. Finnhub's `dp` is percent change versus the
 * previous close, cumulative from the open, so a mid-session row understates
 * the session's full move. Keeping an arbitrary row would feed understated
 * moves into the sigma calculation, sigma would come out too small, and then
 * every minor wobble would look like a 3-sigma event. So we keep the LAST
 * observation of each session and delete the rest.
 *
 * Done in TypeScript rather than SQL deliberately: a window-function DELETE
 * would need a Postgres function, which would need another migration.
 */
export async function pruneIntradayObservations(
  sb: SupabaseClient,
  now: Date = new Date(),
): Promise<PruneResult> {
  // Never touch the current session — it is still being written to.
  const today = etDate(now);

  // symbol|date -> { keepId, keepTs, dropIds }
  const groups = new Map<
    string,
    { keepId: number; keepTs: number; dropIds: number[] }
  >();

  let scanned = 0;
  let offset = 0;

  for (;;) {
    const { data, error } = await sb
      .from("observations")
      .select("id, symbol, ts")
      .order("id", { ascending: true })
      .range(offset, offset + PAGE - 1);

    if (error) throw new Error(`prune scan: ${error.message}`);
    const rows = (data ?? []) as { id: number; symbol: string; ts: string }[];
    if (rows.length === 0) break;

    for (const r of rows) {
      const date = etDate(new Date(r.ts));
      if (date === today) continue;

      const key = `${r.symbol}|${date}`;
      const ts = new Date(r.ts).getTime();
      const g = groups.get(key);

      if (!g) {
        groups.set(key, { keepId: r.id, keepTs: ts, dropIds: [] });
      } else if (ts > g.keepTs) {
        g.dropIds.push(g.keepId); // the previous keeper is now an extra
        g.keepId = r.id;
        g.keepTs = ts;
      } else {
        g.dropIds.push(r.id);
      }
      scanned += 1;
    }

    if (rows.length < PAGE) break;
    offset += PAGE;
  }

  const dropIds = [...groups.values()].flatMap((g) => g.dropIds);

  // Delete in batches; a single .in() with thousands of ids makes a URL that
  // exceeds what PostgREST will accept.
  for (let i = 0; i < dropIds.length; i += 200) {
    const batch = dropIds.slice(i, i + 200);
    const { error } = await sb.from("observations").delete().in("id", batch);
    if (error) throw new Error(`prune delete: ${error.message}`);
  }

  return { scanned, kept: groups.size, deleted: dropIds.length };
}
