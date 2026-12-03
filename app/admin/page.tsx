import { clerkClient } from "@clerk/nextjs/server";
import { serviceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const box: React.CSSProperties = {
  border: "1px solid var(--line)",
  borderRadius: 8,
  padding: "1rem",
  background: "var(--panel)",
};

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div style={box}>
      <div style={{ color: "var(--muted)", fontSize: ".8rem" }}>{label}</div>
      <div style={{ fontSize: "1.6rem" }}>{value}</div>
    </div>
  );
}

async function load() {
  const sb = serviceClient();
  const [events, surveys, articles, lastRun] = await Promise.all([
    sb.from("events").select("status").limit(1000),
    sb.from("manual_surveys").select("spent_usd, sent, results_at").limit(1000),
    sb.from("bellwether_articles").select("id", { count: "exact", head: true }),
    sb.from("trigger_runs").select("*").order("started_at", { ascending: false }).limit(1),
  ]);

  const byStatus: Record<string, number> = {};
  for (const e of events.data ?? []) byStatus[e.status] = (byStatus[e.status] ?? 0) + 1;

  const rows = surveys.data ?? [];
  const spent = rows.reduce((n, s) => n + Number(s.spent_usd ?? 0), 0);

  let admins = 0;
  let users = 0;
  try {
    const client = await clerkClient();
    users = await client.users.getCount();
    const list = await client.users.getUserList({ limit: 100 });
    admins = list.data.filter((u) => (u.publicMetadata as { role?: string })?.role === "admin").length;
  } catch {
    // Clerk unreachable: show zeros rather than break the page.
  }

  return {
    byStatus,
    surveysSent: rows.filter((s) => s.sent).length,
    surveysWithResults: rows.filter((s) => s.results_at).length,
    spent,
    articles: articles.count ?? 0,
    lastRun: (lastRun.data?.[0] ?? null) as Record<string, unknown> | null,
    users,
    admins,
    errors: [events.error, surveys.error, articles.error].filter(Boolean).map((e) => e?.message),
  };
}

export default async function Admin() {
  const d = await load();
  const statuses = ["new", "claimed", "surveying", "published", "failed"];
  const started = d.lastRun?.started_at ?? d.lastRun?.created_at;

  return (
    <main>
      <h1>Admin</h1>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: ".75rem" }}>
        <Stat label="Articles published" value={d.articles} />
        <Stat label="Surveys sent" value={d.surveysSent} />
        <Stat label="Surveys with results" value={d.surveysWithResults} />
        <Stat label="Spent (USDC)" value={`$${d.spent.toFixed(2)}`} />
        <Stat label="Accounts" value={d.users} />
        <Stat label="Admins" value={d.admins} />
      </div>

      <h2 style={{ marginTop: "2rem" }}>Events by status</h2>
      <div style={{ display: "flex", gap: ".75rem", flexWrap: "wrap" }}>
        {statuses.map((s) => (
          <span key={s} style={{ ...box, padding: ".4rem .8rem" }}>
            {s}: <strong>{d.byStatus[s] ?? 0}</strong>
          </span>
        ))}
      </div>

      <h2 style={{ marginTop: "2rem" }}>Trigger layer</h2>
      <p style={{ color: "var(--muted)" }}>
        {started ? `Last poll: ${new Date(String(started)).toLocaleString()}` : "No poll recorded yet."}
      </p>
      {d.errors.length > 0 && (
        <p style={{ color: "var(--danger)" }}>Data errors: {d.errors.join("; ")}</p>
      )}
    </main>
  );
}
