import Link from "next/link";
import { notFound } from "next/navigation";
import BarChart from "@/components/BarChart";
import Markdown from "@/components/Markdown";
import { listArticles, type ArticleRecord } from "@/lib/newsroom/store";
import {
  FEATURED_SYNTHETIC_ARTICLE,
  SAMPLE_ARTICLES,
  type SampleChart,
  type SampleArticle,
} from "@/lib/newsroom/samples";

export const dynamic = "force-dynamic";

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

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

const FED_SYNTHETIC_CHARTS: SampleChart[] = [
  {
    title: "Approval was positive, but not unanimous",
    question: "How did the simulated panel respond to the Fed's third cut?",
    kind: "cohort",
    series: ["Approved", "Disapproved"],
    rows: [{ label: "Panel responses", values: [55, 28] }],
    unit: "%",
    note: "Synthetic demonstration data from 47 fictional AI personas; 17% were undecided.",
  },
  {
    title: "Planned moves split across three destinations",
    question: "Where did respondents say they would direct spare cash?",
    kind: "cohort",
    series: ["Respondents"],
    rows: [
      { label: "Bonds", values: [34] },
      { label: "Cash", values: [32] },
      { label: "Equities", values: [34] },
    ],
    unit: "%",
    note: "Synthetic demonstration data; percentages are rounded from the 47-person fictional panel.",
  },
];

function SampleArticle({ a }: { a: SampleArticle }) {
  return (
    <>
      <figure className="hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={a.hero.url} alt={a.hero.alt} />
        <figcaption>{a.hero.alt}. Photograph: {a.hero.credit}, {a.hero.license}.</figcaption>
      </figure>

      <p className="byline">By the Financial Autopress Desk · fielded {fmtDate(a.trigger.date)} · n=100 · trigger score {a.trigger.score}{a.trigger.sigma > 0 && ` · ${a.trigger.sigma}σ`}</p>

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

      <details className="method">
        <summary>Methodology</summary>
        <p>{a.methodology}</p>
      </details>
    </>
  );
}

function RealArticle({ a }: { a: ArticleRecord }) {
  const hasSyntheticPanel = a.headline.toLowerCase().includes("synthetic panel");

  return (
    <>
      <p className="byline">By the Financial Autopress Desk · {fmtDateTime(a.createdAt)} · written by {a.model}</p>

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

      {hasSyntheticPanel && FED_SYNTHETIC_CHARTS.map((chart) => <BarChart chart={chart} key={chart.title} />)}

      <Markdown text={a.bodyMarkdown} />
      {a.methodology && (
        <details className="method">
          <summary>Methodology</summary>
          <p>{a.methodology}</p>
          {a.question && <p><em>Research brief:</em> {a.question}</p>}
        </details>
      )}
    </>
  );
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const sample = [FEATURED_SYNTHETIC_ARTICLE, ...SAMPLE_ARTICLES].find((a) => a.slug === slug);

  let article: ArticleRecord | null = null;
  if (!sample) {
    try {
      article = (await listArticles()).find((a) => a.id === slug) ?? null;
    } catch {
      article = null;
    }
  }

  if (!sample && !article) notFound();

  const date = sample ? fmtDate(sample.trigger.date) : fmtDate(article!.createdAt);
  const event = sample
    ? `${sample.trigger.label} ${sample.trigger.move}`
    : `${article!.trigger?.symbol ?? "Survey"}${article!.trigger?.percentChange !== null && article!.trigger?.percentChange !== undefined ? ` ${article!.trigger.percentChange > 0 ? "+" : ""}${article!.trigger.percentChange.toFixed(1)}%` : ""}`;
  const headline = sample ? sample.headline : article!.headline;
  const standfirst = sample ? sample.standfirst : article!.standfirst;

  return (
    <main className="article-page">
      <style>{`
        .article-page { max-width: 900px; margin: 0 auto; padding: 3rem 1.5rem 4rem; }
        .back-link { color: var(--accent); display: inline-block; font-size: .72rem; font-weight: 700; letter-spacing: .1em; margin-bottom: 2.8rem; text-decoration: none; text-transform: uppercase; }
        .article-header { border-bottom: 1px solid var(--fg); margin-bottom: 1.5rem; padding-bottom: 1.6rem; }
        .article-kicker { color: var(--muted); font-size: .72rem; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; }
        .article-header h1 { color: var(--navy); font: 700 clamp(2.5rem, 6vw, 5.4rem)/.95 Georgia, 'Times New Roman', serif; letter-spacing: -.055em; margin: .8rem 0 1rem; max-width: 820px; }
        .article-standfirst { color: #4d5559; font-size: 1.12rem; line-height: 1.55; margin: 0; max-width: 740px; }
        .article-body { max-width: 820px; }
        .hero { margin: 0 0 .7rem; }
        .hero img { border-radius: 2px; display: block; width: 100%; }
        .hero figcaption { color: var(--muted); font-size: .7rem; margin-top: .4rem; }
        .byline { color: var(--muted); font-size: .73rem; margin: .9rem 0 1.5rem; }
        .stats { border-bottom: 1px solid var(--line); border-top: 1px solid var(--line); display: flex; flex-wrap: wrap; gap: 0; margin: 0 0 1.7rem; padding: 1rem 0; }
        .stat { border-left: 2px solid var(--accent); flex: 1 1 150px; padding: 0 .8rem; }
        .stat-value { color: var(--navy); font: 700 1.8rem/1 Georgia, 'Times New Roman', serif; font-variant-numeric: tabular-nums; }
        .stat-label { color: var(--muted); font-size: .74rem; line-height: 1.35; margin-top: .25rem; }
        .article-body h2 { color: var(--navy); font: 700 1.35rem/1.15 Georgia, 'Times New Roman', serif; margin: 2rem 0 .7rem; }
        .article-body p { color: #30383d; font: 1.03rem/1.7 Georgia, 'Times New Roman', serif; }
        blockquote { border-left: 3px solid var(--accent); margin: 1.8rem 0; padding: 0 0 0 1.1rem; }
        blockquote p { color: var(--navy); font-size: 1.2rem; line-height: 1.4; margin: 0 0 .4rem; }
        blockquote cite { color: var(--muted); font: .78rem Arial, sans-serif; }
        .findings { background: #f4f0e8; border: 1px solid var(--line); border-radius: 2px; font-family: Arial, sans-serif; font-size: .87rem; margin-bottom: 1.4rem; padding: 1rem; }
        .findings-head { color: var(--muted); font-size: .67rem; font-weight: 700; letter-spacing: .12em; margin-bottom: .55rem; }
        .findings div { margin-bottom: .3rem; }
        .muted { color: var(--muted); }
        .method { border-top: 1px solid var(--line); margin-top: 1.8rem; padding-top: .9rem; }
        .method summary { color: var(--muted); cursor: pointer; font-size: .75rem; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
        .method p { color: #30383d; font: 1.03rem/1.7 Georgia, 'Times New Roman', serif; }
        @media (max-width: 560px) { .article-page { padding: 2rem 1rem 3rem; } .stat { flex-basis: 45%; margin-bottom: .7rem; } }
      `}</style>

      <Link href="/newspaper" className="back-link">← Back to the newspaper</Link>
      <header className="article-header">
        <div className="article-kicker">{date} · {event}</div>
        <h1>{headline}</h1>
        {standfirst && <p className="article-standfirst">{standfirst}</p>}
      </header>
      <article className="article-body">
        {sample ? <SampleArticle a={sample} /> : <RealArticle a={article!} />}
      </article>
    </main>
  );
}
