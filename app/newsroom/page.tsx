"use client";

import { useEffect, useState } from "react";

interface EventRow {
  id: string;
  created_at: string;
  kind: string;
  symbol: string | null;
  percent_change: number | null;
  score: number;
  status: string;
  is_simulated: boolean;
}
interface SurveyRow {
  id: string;
  event_id: string | null;
  sent: boolean;
  results_at: string | null;
  results_attempts: number;
  spent_usd: number;
  public_url: string | null;
}
interface ArticleRow {
  id: string;
  event_id: string | null;
  headline: string;
}
interface State {
  config: { guarded: boolean; recipients: string[]; minWaitMinutes: number; maxResultsAttempts: number };
  events: EventRow[];
  surveys: SurveyRow[];
  articles: ArticleRow[];
  error?: string;
}

const box: React.CSSProperties = {
  border: "1px solid var(--line)",
  borderRadius: 8,
  padding: "1rem",
  background: "var(--panel)",
};

const STATUS_COLOUR: Record<string, string> = {
  new: "var(--accent)",
  claimed: "var(--muted)",
  surveying: "var(--accent)",
  published: "#2a9d4a",
  failed: "var(--danger)",
};

export default function Newsroom() {
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [symbol, setSymbol] = useState("NVDA");
  const [move, setMove] = useState("-9.1");

  async function refresh() {
    const res = await fetch("/api/pipeline/state");
    const data = (await res.json()) as State;
    setState(data);
    if (data.error) setError(data.error);
  }

  useEffect(() => {
    void refresh();
  }, []);

  const say = (line: string) =>
    setLog((l) => [`${new Date().toLocaleTimeString()} · ${line}`, ...l].slice(0, 12));

  async function simulate() {
    setError(null);
    setBusy("Firing a trigger through the real scoring and suppression chain…");
    try {
      const res = await fetch("/api/triggers/simulate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ symbol, percentChange: Number(move) }),
      });
      const d = await res.json();
      if (!res.ok) setError(d.error ?? "The trigger failed.");
      else
        say(
          d.fired
            ? `${d.symbol} fired — score ${d.score}, event ${String(d.eventId).slice(0, 8)}`
            : `${d.symbol} scored ${d.score} but was suppressed: ${d.suppressedBy}`,
        );
      await refresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(null);
    }
  }

  async function run() {
    setError(null);
    setBusy(
      "Claiming an event, writing the brief, designing and emailing the survey, then " +
        "checking whether an earlier survey is ready to publish. This takes a few minutes.",
    );
    try {
      const res = await fetch("/api/pipeline/run", { method: "POST" });
      const d = await res.json();
      if (!d.ok) {
        setError(d.error ?? "The pipeline failed.");
      } else {
        for (const c of d.commissioned ?? []) {
          say(
            c.sent
              ? `commissioned ${c.symbol ?? ""} — survey sent, $${Number(c.spentUsd).toFixed(2)}`
              : `commissioned ${c.symbol ?? ""} but the send did not confirm: ${c.error ?? ""}`,
          );
        }
        if (d.published) {
          say(
            d.published.published
              ? `PUBLISHED: ${d.published.headline}`
              : `not ready: ${d.published.reason}`,
          );
        }
        if (!d.commissioned?.length && !d.published) {
          say("nothing to do — no unclaimed events, nothing awaiting results");
        }
      }
      await refresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(null);
    }
  }

  async function resume(id: string) {
    setBusy("Answering the publish gate again…");
    try {
      const res = await fetch("/api/survey/send", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const d = await res.json();
      say(d.ok ? "invitations sent" : `still not sent: ${d.error ?? ""}`);
      await refresh();
    } finally {
      setBusy(null);
    }
  }

  const surveyFor = (id: string) => state?.surveys.find((s) => s.event_id === id);
  const articleFor = (id: string) => state?.articles.find((a) => a.event_id === id);

  return (
    <main>
      <style>{`
        input { font-family: inherit; font-size:.95rem; padding:.45rem; border:1px solid var(--line);
                border-radius:6px; background:var(--bg); color:var(--fg); }
        button { font-family: inherit; font-size:.95rem; padding:.55rem 1.1rem; border:1px solid var(--line);
                 border-radius:6px; background:var(--panel); color:var(--fg); cursor:pointer; }
        button:hover:not(:disabled) { border-color: var(--accent); }
        button:disabled { opacity:.5; cursor:not-allowed; }
        table { border-collapse: collapse; width:100%; font-size:.85rem; }
        th, td { text-align:left; padding:.45rem .5rem; border-bottom:1px solid var(--line); vertical-align:top; }
        th { color: var(--muted); font-weight:400; font-size:.75rem; text-transform:uppercase; letter-spacing:.06em; }
      `}</style>

      <h1 style={{ marginBottom: ".25rem" }}>Newsroom</h1>
      <p style={{ color: "var(--muted)", marginTop: 0 }}>
        No questions are written by hand. A market event clears the scoring threshold,
        Claude writes the research brief, Flashpoint designs and emails the survey, and
        when the answers land Claude writes the article.
      </p>

      {state?.config && (
        <p style={{ ...box, fontSize: ".85rem" }}>
          Every survey goes to <strong>{state.config.recipients.join(", ")}</strong>.
          Results are first requested {state.config.minWaitMinutes} minutes after sending,
          at most {state.config.maxResultsAttempts} times.
        </p>
      )}

      <section style={{ ...box, marginTop: "1.5rem" }}>
        <div style={{ display: "flex", gap: ".5rem", alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ color: "var(--muted)", fontSize: ".85rem" }}>Simulate a trigger:</span>
          <input value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} style={{ width: 90 }} />
          <input value={move} onChange={(e) => setMove(e.target.value)} style={{ width: 80 }} />
          <span style={{ color: "var(--muted)", fontSize: ".85rem" }}>%</span>
          <button onClick={simulate} disabled={!!busy || !!state?.config.guarded}>Fire trigger</button>
          <span style={{ flex: 1 }} />
          <button onClick={run} disabled={!!busy || !!state?.config.guarded}>Run pipeline now</button>
        </div>
        <p style={{ color: "var(--muted)", fontSize: ".8rem", marginBottom: 0 }}>
          {state?.config.guarded
            ? "These buttons are disabled because PIPELINE_REQUIRE_SECRET is on — in production the scheduled job drives the pipeline, so the endpoints are not open to the internet."
            : "A commissioned story costs about $2.50 in USDC plus ~2\u00a2 to Anthropic. Each results check is another $0.50."}
        </p>
      </section>

      {busy && <p style={{ ...box, marginTop: "1rem", borderColor: "var(--accent)" }}>{busy}</p>}
      {error && (
        <p style={{ ...box, marginTop: "1rem", borderColor: "var(--danger)" }}>
          <strong>Error:</strong> {error}
        </p>
      )}

      {log.length > 0 && (
        <section style={{ ...box, marginTop: "1rem" }}>
          <div style={{ color: "var(--muted)", fontSize: ".75rem", marginBottom: ".5rem" }}>
            THIS SESSION
          </div>
          {log.map((l, i) => (
            <div key={i} style={{ fontSize: ".82rem" }}>{l}</div>
          ))}
        </section>
      )}

      <h2 style={{ marginTop: "2.5rem" }}>Stories</h2>
      {state && state.events.length === 0 && (
        <p style={{ color: "var(--muted)" }}>
          No events yet. Fire a trigger above, or wait for the hourly poll to find one.
        </p>
      )}

      {state && state.events.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Event</th><th>Score</th><th>Status</th><th>Survey</th><th>Article</th>
            </tr>
          </thead>
          <tbody>
            {state.events.map((e) => {
              const s = surveyFor(e.id);
              const a = articleFor(e.id);
              return (
                <tr key={e.id}>
                  <td>
                    <strong>{e.symbol ?? e.kind}</strong>
                    {e.percent_change !== null && (
                      <> {Number(e.percent_change) > 0 ? "+" : ""}{Number(e.percent_change).toFixed(1)}%</>
                    )}
                    <div style={{ color: "var(--muted)", fontSize: ".75rem" }}>
                      {new Date(e.created_at).toLocaleString()}
                      {e.is_simulated && " · simulated"}
                    </div>
                  </td>
                  <td>{e.score}</td>
                  <td style={{ color: STATUS_COLOUR[e.status] ?? "var(--fg)" }}>{e.status}</td>
                  <td>
                    {!s && <span style={{ color: "var(--muted)" }}>—</span>}
                    {s && (
                      <>
                        {s.sent ? "sent" : "not sent"}
                        {s.results_at
                          ? " · results in"
                          : s.results_attempts > 0
                            ? ` · ${s.results_attempts} check${s.results_attempts === 1 ? "" : "s"}`
                            : ""}
                        <div style={{ color: "var(--muted)", fontSize: ".75rem" }}>
                          ${Number(s.spent_usd).toFixed(2)}
                          {s.public_url && (
                            <> · <a href={s.public_url} target="_blank" rel="noreferrer">open</a></>
                          )}
                        </div>
                        {!s.sent && (
                          <button onClick={() => resume(s.id)} disabled={!!busy}
                            style={{ marginTop: ".3rem", fontSize: ".78rem", padding: ".3rem .6rem" }}>
                            Resume send
                          </button>
                        )}
                      </>
                    )}
                  </td>
                  <td>
                    {a ? <a href="/newspaper">{a.headline.slice(0, 44)}…</a>
                       : <span style={{ color: "var(--muted)" }}>—</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </main>
  );
}
