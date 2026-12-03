import Link from "next/link";
import { listArticles, type ArticleRecord } from "@/lib/newsroom/store";
import {
  FEATURED_SYNTHETIC_ARTICLE,
  SAMPLE_ARTICLES,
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

function SampleCard({ a }: { a: SampleArticle }) {
  return (
    <Link href={`/newspaper/${a.slug}`} className="card card-link">
      <div className="card-media">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={a.hero.url} alt={a.hero.alt} loading="lazy" />
      </div>
      <div className="card-text">
        <div className="kicker">{fmtDate(a.trigger.date)} · {a.trigger.label} {a.trigger.move}</div>
        <h2>{a.headline}</h2>
        <p className="standfirst">{a.standfirst}</p>
        <span className="more">Open article →</span>
      </div>
    </Link>
  );
}

const visualForArticle = (a: ArticleRecord) => {
  const searchable = `${a.trigger?.symbol ?? ""} ${a.headline} ${a.standfirst}`.toLowerCase();

  if (searchable.includes("nvidia") || searchable.includes("nvda")) {
    return {
      url: "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=900&q=80",
      alt: "Close-up of an illuminated computer chip",
    };
  }
  if (searchable.includes("fed") || searchable.includes("rate") || searchable.includes("bond")) {
    return {
      url: "https://images.unsplash.com/photo-1526304640581-d334cdbbf45e?auto=format&fit=crop&w=900&q=80",
      alt: "Coins and financial charts representing monetary policy",
    };
  }
  if (searchable.includes("oil") || searchable.includes("crude") || searchable.includes("energy")) {
    return {
      url: "https://images.unsplash.com/photo-1580674684081-7617fbf3d745?auto=format&fit=crop&w=900&q=80",
      alt: "Industrial pipes and energy infrastructure",
    };
  }
  return {
    url: "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&w=900&q=80",
    alt: "Market data on a trading screen",
  };
};

const isNvidiaStory = (a: ArticleRecord) => {
  const searchable = `${a.trigger?.symbol ?? ""} ${a.headline} ${a.standfirst}`.toLowerCase();
  return searchable.includes("nvidia") || searchable.includes("nvda");
};

function RealCard({ a }: { a: ArticleRecord }) {
  const visual = visualForArticle(a);

  return (
    <Link href={`/newspaper/${a.id}`} className="card card-link">
      <div className="card-media">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={visual.url} alt={visual.alt} loading="lazy" />
      </div>
      <div className="card-text wide">
        <div className="kicker">
          {fmtDate(a.createdAt)} · {a.trigger?.symbol ?? "Survey"}{" "}
          {a.trigger?.percentChange !== null && a.trigger?.percentChange !== undefined
            ? `${a.trigger.percentChange > 0 ? "+" : ""}${a.trigger.percentChange.toFixed(1)}%`
            : ""}
        </div>
        <h2>{a.headline}</h2>
        {a.standfirst && <p className="standfirst">{a.standfirst}</p>}
        <span className="more">Open article →</span>
      </div>
    </Link>
  );
}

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
        .masthead { border-bottom: 1px solid var(--fg); padding-bottom: 1.5rem; position: relative; text-align: center; }
        .masthead-copy { margin: 0 auto; }
        /* nowrap keeps it one line; the vw term shrinks the type on narrow
           screens instead of letting it overflow the page. */
        .masthead h1 { color: var(--navy); font: 700 clamp(1.7rem, 8.6vw, 6.6rem)/1 Georgia, 'Times New Roman', serif; letter-spacing: -.055em; margin: 0; white-space: nowrap; }
        .eyebrow { color: var(--accent); font-size: clamp(.78rem, 1.5vw, 1.08rem); font-weight: 700; letter-spacing: .2em; margin: 1rem 0 0; text-transform: uppercase; }
        .section-head { align-items: center; color: var(--navy); display: flex; font-size: .7rem; font-weight: 700; gap: .8rem; letter-spacing: .15em; margin: 3.4rem 0 1rem; text-transform: uppercase; }
        .section-head::after { background: var(--line); content: ''; flex: 1; height: 1px; }
        .card { background: var(--panel); border: 1px solid var(--line); border-radius: 3px; box-shadow: 0 8px 20px rgba(24,33,43,.035); margin-bottom: 1rem; overflow: hidden; transition: border-color .2s, box-shadow .2s; }
        .card-link { color: inherit; display: flex; gap: 1.5rem; padding: 1.3rem; text-decoration: none; }
        .card:hover { background: #f7f3ec; border-color: #a9a095; box-shadow: 0 12px 30px rgba(24,33,43,.08); }
        .card-media { flex: 0 0 220px; }
        .card-media img { border-radius: 2px; display: block; filter: saturate(.85); height: 142px; object-fit: cover; width: 220px; }
        .card-text { flex: 1; min-width: 0; }
        .card-text.wide { flex: 1 1 100%; }
        .card h2 { color: var(--navy); font: 700 clamp(1.45rem, 2.5vw, 2.1rem)/1.08 Georgia, 'Times New Roman', serif; letter-spacing: -.03em; margin: .5rem 0 .6rem; }
        .standfirst { color: #4d5559; font-size: .95rem; line-height: 1.5; margin: 0 0 .7rem; max-width: 760px; }
        .kicker { color: var(--muted); display: flex; flex-wrap: wrap; font-size: .67rem; font-weight: 700; gap: .55rem; letter-spacing: .1em; text-transform: uppercase; }
        .more { color: var(--accent); display: inline-block; font-size: .73rem; font-weight: 700; letter-spacing: .08em; margin-top: .3rem; text-transform: uppercase; }
        .site-footer { border-top: 1px solid var(--fg); color: var(--muted); display: flex; font-size: .7rem; justify-content: space-between; letter-spacing: .08em; margin-top: 4.5rem; padding: 1.3rem 0 2rem; text-transform: uppercase; }
        @media (max-width: 560px) {
          .newspaper-page { padding: 2.5rem 1rem 0; }
          .card-link { flex-direction: column; }
          .card-media, .card-media img { width: 100%; }
          .card-media { flex-basis: auto; }
          .card-media img { height: 190px; }
          .site-footer { align-items: start; flex-direction: column; gap: .45rem; }
        }
      `}</style>

      <header className="masthead">
        <div className="masthead-copy">
          <h1>Financial Autopress</h1>
          <p className="eyebrow">The autonomous market intelligence paper</p>
        </div>
      </header>

      {error && (
        <p style={{ border: "1px solid var(--danger)", borderRadius: 8, padding: "1rem", fontSize: ".9rem" }}>
          <strong>Storage error:</strong> {error}
        </p>
      )}

      {real.length > 0 && (
        <>
          <div className="section-head">Latest reporting</div>
          {(() => {
            let nvidiaCount = 0;
            let insertedSynthetic = false;
            const cards = real.flatMap((a) => {
              if (isNvidiaStory(a)) {
                nvidiaCount += 1;
                if (nvidiaCount === 1) {
                  insertedSynthetic = true;
                  return [
                    <RealCard key={a.id} a={a} />,
                    <SampleCard key={FEATURED_SYNTHETIC_ARTICLE.slug} a={FEATURED_SYNTHETIC_ARTICLE} />,
                  ];
                }
                if (nvidiaCount === 2) return [];
              }
              return [<RealCard key={a.id} a={a} />];
            });
            if (!insertedSynthetic) {
              cards.push(<SampleCard key={FEATURED_SYNTHETIC_ARTICLE.slug} a={FEATURED_SYNTHETIC_ARTICLE} />);
            }
            return cards;
          })()}
        </>
      )}

      <div className="section-head">Selected stories</div>
      {SAMPLE_ARTICLES
        .filter((a) => a.slug !== FEATURED_SYNTHETIC_ARTICLE.slug)
        .map((a) => <SampleCard key={a.slug} a={a} />)}

      <footer className="site-footer">
        <span>Financial Autopress</span>
        <span>Built from live investor sentiment</span>
      </footer>
    </main>
  );
}
