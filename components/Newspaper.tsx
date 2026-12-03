import BarChart from "@/components/BarChart";
import Markdown from "@/components/Markdown";
import { listArticles, type ArticleRecord } from "@/lib/newsroom/store";
import { SAMPLE_ARTICLES, type SampleArticle } from "@/lib/newsroom/samples";

const KIND_LABEL: Record<string, string> = {
  single_stock_shock: "SINGLE-STOCK SHOCK",
  index_move: "INDEX MOVE",
  volatility_spike: "VOLATILITY SPIKE",
  commodity_move: "COMMODITY MOVE",
  macro_release: "MACRO RELEASE",
  probability_shift: "PROBABILITY SHIFT",
};

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

/* ------------------------------------------------------------------ sample */

function SampleCard({ a }: { a: SampleArticle }) {
  return (
    <details className="card">
      <summary>
        <div className="card-media">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={a.hero.url} alt={a.hero.alt} loading="lazy" />
        </div>
        <div className="card-text">
          <div className="kicker">
            <span className="badge-sample">SAMPLE</span>
            <span>
              {KIND_LABEL[a.trigger.kind] ?? a.trigger.kind} · {a.trigger.label}{" "}
              {a.trigger.move} · {fmtDate(a.trigger.date)}
            </span>
          </div>
          <h2>{a.headline}</h2>
          <p className="standfirst">{a.standfirst}</p>
          <span className="more">Read the full story →</span>
        </div>
      </summary>

      <div className="article">
        <figure className="hero">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={a.hero.url} alt={a.hero.alt} />
          <figcaption>
            {a.hero.alt}. Photograph: {a.hero.credit}, {a.hero.license}.
          </figcaption>
        </figure>

        <p className="byline">
          By the Financial Autopress Desk · fielded {fmtDate(a.trigger.date)} · n=100 ·
          trigger score {a.trigger.score}
          {a.trigger.sigma > 0 && ` · ${a.trigger.sigma}σ`}
        </p>

        <div className="stats">
          {a.stats.map((s) => (
            <div className="stat" key={s.label}>
              <div className="stat-value">{s.value}</div>
              <div className="stat-label">{s.label}</div>
            </div>
          ))}
        </div>

        <BarChart chart={a.charts[0]} />

        <Markdown text={a.body} />

        {a.charts[1] && <BarChart chart={a.charts[1]} />}

        <blockquote>
          <p>“{a.quote.text}”</p>
          <cite>— {a.quote.attribution}</cite>
        </blockquote>

        <details className="method">
          <summary>Methodology</summary>
          <p>{a.methodology}</p>
          <p className="warn">
            The market event above is real. <strong>The survey data is invented</strong>{" "}
            — no survey was fielded and no respondent exists. This article is
            demonstration content.
          </p>
        </details>
      </div>
    </details>
  );
}

/* -------------------------------------------------------------------- real */

function RealCard({ a }: { a: ArticleRecord }) {
  return (
    <details className="card" open>
      <summary>
        <div className="card-text wide">
          <div className="kicker">
            <span className="badge-live">LIVE</span>
            <span>
              {a.trigger
                ? `${KIND_LABEL[a.trigger.kind] ?? a.trigger.kind} · ${a.trigger.symbol ?? ""} ${
                    a.trigger.percentChange !== null
                      ? `${a.trigger.percentChange > 0 ? "+" : ""}${a.trigger.percentChange.toFixed(1)}%`
                      : ""
                  }`
                : "SURVEY"}{" "}
              · {fmtDate(a.createdAt)}
            </span>
          </div>
          <h2>{a.headline}</h2>
          {a.standfirst && <p className="standfirst">{a.standfirst}</p>}
          <span className="more">Read the full story →</span>
        </div>
      </summary>

      <div className="article">
        <p className="byline">
          By the Financial Autopress Desk · {new Date(a.createdAt).toLocaleString()} · written
          by {a.model}
        </p>

        {a.cohortFindings.length > 0 && (
          <div className="findings">
            <div className="findings-head">WHAT EACH GROUP SAID</div>
            {a.cohortFindings.map((f, i) => (
              <div key={i}>
                <strong>{f.cohort}</strong> — {f.finding}
                {typeof f.n === "number" && <span className="muted"> (n={f.n})</span>}
              </div>
            ))}
          </div>
        )}

        <Markdown text={a.bodyMarkdown} />

        {a.methodology && (
          <details className="method">
            <summary>Methodology</summary>
            <p>{a.methodology}</p>
            {a.question && (
              <p>
                <em>Research brief:</em> {a.question}
              </p>
            )}
          </details>
        )}
      </div>
    </details>
  );
}

/* -------------------------------------------------------------------- page */

/**
 * The newspaper front: live articles first, then the sample stories.
 *
 * Lives in components/ rather than in a route so the site root and
 * /newspaper render the same page instead of the root being a bare index of
 * API endpoints.
 */

export default async function Newspaper() {
  let real: ArticleRecord[] = [];
  let error: string | null = null;
  try {
    real = await listArticles();
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <main>
      <style>{`
        .masthead { border-bottom: 2px solid var(--fg); padding-bottom: .9rem; margin-bottom: 2rem; }
        .masthead h1 { font-size: 2.4rem; margin: 0; letter-spacing: -.02em; }
        .masthead p { color: var(--muted); margin: .3rem 0 0; font-size: .88rem; }

        .section-head { font-size: .72rem; letter-spacing: .1em; color: var(--muted);
          text-transform: uppercase; margin: 2.5rem 0 .8rem; }

        .card { border: 1px solid var(--line); border-radius: 10px; overflow: hidden;
          margin-bottom: 1.1rem; background: var(--panel); }
        .card[open] { background: var(--bg); }
        .card > summary { cursor: pointer; display: flex; gap: 1rem; padding: 1rem;
          list-style: none; align-items: flex-start; }
        .card > summary::-webkit-details-marker { display: none; }
        .card > summary:hover { background: color-mix(in oklab, var(--accent) 7%, transparent); }
        .card-media { flex: 0 0 132px; }
        .card-media img { width: 132px; height: 92px; object-fit: cover; border-radius: 6px; display: block; }
        .card-text { flex: 1; min-width: 0; }
        .card-text.wide { flex: 1 1 100%; }
        .card h2 { font-size: 1.3rem; line-height: 1.25; margin: .35rem 0 .4rem; }
        .standfirst { color: var(--muted); font-size: .92rem; margin: 0 0 .5rem; }
        .more { font-size: .78rem; color: var(--accent); }
        .card[open] .more { display: none; }

        .kicker { display: flex; align-items: center; gap: .5rem; flex-wrap: wrap;
          font-size: .7rem; letter-spacing: .07em; color: var(--muted); text-transform: uppercase; }
        .badge-sample { background: var(--muted); color: var(--bg); padding: .1rem .4rem;
          border-radius: 3px; font-weight: 600; letter-spacing: .08em; }
        .badge-live { background: #2a9d4a; color: #fff; padding: .1rem .4rem;
          border-radius: 3px; font-weight: 600; letter-spacing: .08em; }

        .article { padding: 0 1.2rem 1.4rem; }
        .hero img { width: 100%; border-radius: 8px; display: block; }
        .hero { margin: 0 0 .5rem; }
        .hero figcaption { font-size: .72rem; color: var(--muted); margin-top: .4rem; }
        .byline { font-size: .78rem; color: var(--muted); margin: .9rem 0 1.4rem; }

        .stats { display: flex; gap: 1rem; flex-wrap: wrap; margin: 0 0 1.6rem; }
        .stat { flex: 1 1 150px; border-left: 3px solid var(--accent); padding-left: .7rem; }
        .stat-value { font-size: 1.7rem; line-height: 1.1; font-variant-numeric: tabular-nums; }
        .stat-label { font-size: .78rem; color: var(--muted); margin-top: .15rem; }

        .article h2 { font-size: 1.12rem; margin: 1.8rem 0 .6rem; }
        blockquote { border-left: 3px solid var(--line); margin: 1.8rem 0; padding: 0 0 0 1.1rem; }
        blockquote p { font-size: 1.1rem; margin: 0 0 .4rem; }
        blockquote cite { font-size: .78rem; color: var(--muted); font-style: normal; }

        .findings { border: 1px solid var(--line); border-radius: 8px; padding: 1rem;
          background: var(--panel); margin-bottom: 1.4rem; font-size: .9rem; }
        .findings-head { font-size: .7rem; letter-spacing: .08em; color: var(--muted); margin-bottom: .55rem; }
        .findings div { margin-bottom: .3rem; }
        .muted { color: var(--muted); }

        .method { margin-top: 1.8rem; border-top: 1px solid var(--line); padding-top: .9rem; }
        .method summary { cursor: pointer; color: var(--muted); font-size: .82rem; }
        .method p { font-size: .8rem; color: var(--muted); }
        .method .warn { color: var(--danger); }

        @media (max-width: 560px) {
          .card > summary { flex-direction: column; }
          .card-media, .card-media img { width: 100%; }
          .card-media img { height: 150px; }
        }
      `}</style>

      <header className="masthead">
        <h1>Financial Autopress</h1>
        <p>
          Every story is built on a survey. A market event fires, we field it, the
          numbers decide the headline.
        </p>
      </header>

      {error && (
        <p style={{ border: "1px solid var(--danger)", borderRadius: 8, padding: "1rem", fontSize: ".9rem" }}>
          <strong>Storage error:</strong> {error}
        </p>
      )}

      {real.length > 0 && (
        <>
          <div className="section-head">Published from live surveys</div>
          {real.map((a) => (
            <RealCard key={a.id} a={a} />
          ))}
        </>
      )}

      <div className="section-head">
        Sample stories — real market events, invented survey data
      </div>
      {SAMPLE_ARTICLES.map((a) => (
        <SampleCard key={a.slug} a={a} />
      ))}
    </main>
  );
}
