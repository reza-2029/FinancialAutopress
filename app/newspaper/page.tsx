import BarChart from "@/components/BarChart";
import Markdown from "@/components/Markdown";
import { listArticles, type ArticleRecord } from "@/lib/newsroom/store";
import { SAMPLE_ARTICLES, type SampleArticle } from "@/lib/newsroom/samples";

export const dynamic = "force-dynamic";

const KIND_LABEL: Record<string, string> = {
  single_stock_shock: "SINGLE-STOCK SHOCK",
  index_move: "INDEX MOVE",
  volatility_spike: "VOLATILITY SPIKE",
  commodity_move: "COMMODITY MOVE",
  macro_release: "MACRO RELEASE",
  probability_shift: "PROBABILITY SHIFT",
};

/**
 * Formats a date, pinned to UTC.
 *
 * A bare "2025-01-27" parses as UTC midnight, which `toLocaleDateString` then
 * renders in the local zone — so west of Greenwich every story published a day
 * early, and the Nvidia sample claimed to have been fielded the evening BEFORE
 * the drop it surveys. The dates here are calendar days, not instants, so UTC
 * is the only reading that does not move them.
 */
/**
 * The same, with the time of publication. Pinned to UTC for the same reason
 * and one more: this renders on the server, so a local-zone format made the
 * byline depend on where the server happened to be — localhost said 2:00 AM
 * and Vercel said 7:00 AM for one article — and would mismatch on hydration.
 */
const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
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
          By the Bellwether Desk · fielded {fmtDate(a.trigger.date)} · n=100 ·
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
    <details className="card">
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
          By the Bellwether Desk · {fmtDateTime(a.createdAt)} · written by{" "}
          {a.model}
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

export default async function Newspaper() {
  let real: ArticleRecord[] = [];
  let error: string | null = null;
  try {
    real = await listArticles();
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <main className="newspaper-page">
      <style>{`
        .newspaper-page { max-width: 1180px; margin: 0 auto; padding: 3.5rem 1.5rem 0; }
        .masthead { display: flex; align-items: end; justify-content: space-between; gap: 2rem; border-bottom: 1px solid var(--fg); padding-bottom: 1.5rem; }
        .masthead-copy { max-width: 680px; }
        .eyebrow { color: var(--accent); font-size: .68rem; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; margin: 0 0 .8rem; }
        .masthead h1 { color: var(--navy); font: 700 clamp(3rem, 8vw, 6.2rem)/.86 Georgia, 'Times New Roman', serif; letter-spacing: -.065em; margin: 0; }
        .masthead p { color: var(--muted); font-size: 1rem; line-height: 1.5; max-width: 530px; margin: 1.2rem 0 0; }
        .edition-stamp { border-top: 3px solid var(--accent); color: var(--muted); font-size: .68rem; letter-spacing: .11em; line-height: 1.7; min-width: 150px; padding-top: .6rem; text-align: right; text-transform: uppercase; }
        .edition-stamp strong { color: var(--fg); display: block; font-size: .75rem; }
        .section-head { align-items: center; color: var(--navy); display: flex; font-size: .7rem; font-weight: 700; gap: .8rem; letter-spacing: .15em; margin: 3.4rem 0 1rem; text-transform: uppercase; }
        .section-head::after { background: var(--line); content: ''; flex: 1; height: 1px; }
        .card { background: var(--panel); border: 1px solid var(--line); border-radius: 3px; box-shadow: 0 8px 20px rgba(24,33,43,.035); margin-bottom: 1rem; overflow: hidden; transition: border-color .2s, box-shadow .2s; }
        .card:hover { border-color: #a9a095; box-shadow: 0 12px 30px rgba(24,33,43,.08); }
        .card[open] { background: var(--panel); border-color: var(--navy); }
        .card > summary { cursor: pointer; display: flex; gap: 1.5rem; list-style: none; padding: 1.3rem; align-items: flex-start; }
        .card > summary::-webkit-details-marker { display: none; }
        .card > summary:hover { background: #f7f3ec; }
        .card-media { flex: 0 0 220px; }
        .card-media img { width: 220px; height: 142px; object-fit: cover; border-radius: 2px; display: block; filter: saturate(.85); }
        .card-text { flex: 1; min-width: 0; }
        .card-text.wide { flex: 1 1 100%; }
        .card h2 { color: var(--navy); font: 700 clamp(1.45rem, 2.5vw, 2.1rem)/1.08 Georgia, 'Times New Roman', serif; letter-spacing: -.03em; margin: .5rem 0 .6rem; }
        .standfirst { color: #4d5559; font-size: .95rem; line-height: 1.5; margin: 0 0 .7rem; max-width: 760px; }
        .more { color: var(--accent); font-size: .73rem; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
        .card[open] .more { display: none; }
        .kicker { align-items: center; color: var(--muted); display: flex; flex-wrap: wrap; font-size: .67rem; font-weight: 700; gap: .55rem; letter-spacing: .1em; text-transform: uppercase; }
        .badge-sample, .badge-live { border-radius: 2px; color: #fff; font-size: .62rem; font-weight: 700; letter-spacing: .1em; padding: .18rem .42rem; }
        .badge-sample { background: #7b827e; }
        .badge-live { background: #26805a; }
        .article { border-top: 1px solid var(--line); margin: 0 1.3rem; padding: 1.3rem 0 1.8rem; max-width: 820px; }
        .hero img { width: 100%; border-radius: 2px; display: block; }
        .hero { margin: 0 0 .5rem; }
        .hero figcaption { color: var(--muted); font-size: .7rem; margin-top: .4rem; }
        .byline { color: var(--muted); font-size: .73rem; margin: .9rem 0 1.4rem; }
        .stats { border-bottom: 1px solid var(--line); border-top: 1px solid var(--line); display: flex; gap: 0; flex-wrap: wrap; margin: 0 0 1.6rem; padding: 1rem 0; }
        .stat { border-left: 2px solid var(--accent); flex: 1 1 150px; padding: 0 .8rem; }
        .stat-value { color: var(--navy); font: 700 1.8rem/1 Georgia, 'Times New Roman', serif; font-variant-numeric: tabular-nums; }
        .stat-label { color: var(--muted); font-size: .74rem; line-height: 1.35; margin-top: .25rem; }
        .article h2 { color: var(--navy); font: 700 1.35rem/1.15 Georgia, 'Times New Roman', serif; margin: 2rem 0 .7rem; }
        .article p { color: #30383d; font-family: Georgia, 'Times New Roman', serif; font-size: 1.03rem; line-height: 1.7; }
        blockquote { border-left: 3px solid var(--accent); margin: 1.8rem 0; padding: 0 0 0 1.1rem; }
        blockquote p { color: var(--navy); font-size: 1.2rem; line-height: 1.4; margin: 0 0 .4rem; }
        blockquote cite { color: var(--muted); font: .78rem Arial, sans-serif; }
        .findings { background: #f4f0e8; border: 1px solid var(--line); border-radius: 2px; font-family: Arial, sans-serif; font-size: .87rem; margin-bottom: 1.4rem; padding: 1rem; }
        .findings-head { color: var(--muted); font-size: .67rem; font-weight: 700; letter-spacing: .12em; margin-bottom: .55rem; }
        .findings div { margin-bottom: .3rem; }
        .muted { color: var(--muted); }
        .method { border-top: 1px solid var(--line); margin-top: 1.8rem; padding-top: .9rem; }
        .method summary { color: var(--muted); cursor: pointer; font-size: .75rem; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
        .method p { color: var(--muted); font: .8rem/1.5 Arial, sans-serif; }
        .method .warn { color: var(--danger); }
        .site-footer { border-top: 1px solid var(--fg); color: var(--muted); display: flex; font-size: .7rem; justify-content: space-between; letter-spacing: .08em; margin-top: 4.5rem; padding: 1.3rem 0 2rem; text-transform: uppercase; }
        @media (max-width: 560px) {
          .newspaper-page { padding: 2.5rem 1rem 0; }
          .masthead { align-items: start; flex-direction: column; }
          .edition-stamp { text-align: left; }
          .card > summary { flex-direction: column; }
          .card-media, .card-media img { width: 100%; }
          .card-media { flex-basis: auto; }
          .card-media img { height: 190px; }
          .article { margin: 0 1rem; }
          .stat { flex-basis: 45%; margin-bottom: .7rem; }
          .site-footer { align-items: start; flex-direction: column; gap: .45rem; }
        }
      `}</style>

      <header className="masthead">
        <div className="masthead-copy">
          <p className="eyebrow">The daily market intelligence paper</p>
          <h1>Financial<br />Autopress</h1>
          <p>Every story is built on a survey. Market events become questions, and the numbers decide the headline.</p>
        </div>
        <div className="edition-stamp"><strong>Edition 01</strong>Independent<br />Investor intelligence</div>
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

      <footer className="site-footer">
        <span>Financial Autopress</span>
        <span>Built from live investor sentiment</span>
      </footer>
    </main>
  );
}
