import { list } from "@/lib/flashpoint/store";

export const dynamic = "force-dynamic";

export default async function Surveys() {
  let surveys: Awaited<ReturnType<typeof list>> = [];
  let error: string | null = null;
  try {
    surveys = await list();
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }

  return (
    <main>
      <h1>Survey results</h1>
      {error && <p style={{ color: "var(--danger)" }}>{error}</p>}
      {surveys.length === 0 && !error && <p style={{ color: "var(--muted)" }}>No surveys yet.</p>}
      {surveys.map((s) => (
        <details
          key={s.id}
          style={{ border: "1px solid var(--line)", borderRadius: 8, padding: ".75rem 1rem", marginBottom: ".75rem", background: "var(--panel)" }}
        >
          <summary style={{ cursor: "pointer" }}>
            <strong>{s.question}</strong>
            <span style={{ color: "var(--muted)", fontSize: ".8rem" }}>
              {" "}· {s.sent ? "sent" : "not sent"} · {s.resultsAt ? "results in" : "awaiting results"} · $
              {s.spentUsd.toFixed(2)} · {new Date(s.createdAt).toLocaleString()}
            </span>
          </summary>
          {s.error && <p style={{ color: "var(--danger)" }}>{s.error}</p>}
          {s.publicUrl && (
            <p>
              <a href={s.publicUrl} target="_blank" rel="noreferrer">Public survey link</a>
            </p>
          )}
          <pre style={{ whiteSpace: "pre-wrap" }}>{s.results ?? "No results fetched yet."}</pre>
        </details>
      ))}
    </main>
  );
}
