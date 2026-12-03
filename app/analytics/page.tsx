import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import LadderChart from "@/components/analytics/LadderChart";
import { currentAnalyticsAdmin, sessionCookie } from "@/lib/analytics-auth";
import {
  AGE_COHORTS,
  CHURN_REASONS,
  INCOME_COHORTS,
  PANEL,
  REGION_COHORTS,
  TOPIC_LIFT,
  TRUST_PREMIUM,
  bestPriceFor,
  rankedSegments,
  singlePriceVsTiered,
} from "@/lib/analytics/audience";

// Never prerender: what this page shows depends on the request's session.
export const dynamic = "force-dynamic";

const money = (n: number) => `$${n.toLocaleString("en-US")}`;

const CSS = `
  .analytics { max-width: 1180px; margin: 0 auto; padding: 3rem 1.5rem 4rem; }
  .analytics-head { align-items: baseline; border-bottom: 1px solid var(--fg); display: flex; flex-wrap: wrap; gap: 1rem; justify-content: space-between; padding-bottom: 1.1rem; }
  .analytics-head h1 { color: var(--navy); font: 700 clamp(2rem, 4vw, 3rem)/1 Georgia, 'Times New Roman', serif; letter-spacing: -.04em; margin: 0; }
  .analytics-kicker { color: var(--accent); font-size: .68rem; font-weight: 700; letter-spacing: .2em; margin: 0 0 .5rem; text-transform: uppercase; }
  .analytics-who { color: var(--muted); font-size: .7rem; letter-spacing: .08em; text-transform: uppercase; }
  .analytics-who form { display: inline; }
  .signout { background: none; border: 0; color: var(--accent); cursor: pointer; font: inherit; font-size: .7rem; font-weight: 700; letter-spacing: .08em; padding: 0 0 0 .8rem; text-transform: uppercase; }
  .signout:hover { text-decoration: underline; }

  .provenance { background: #fdf4ec; border: 1px solid #e4c3a6; border-radius: 3px; color: #7a4a1d; font-size: .8rem; line-height: 1.55; margin: 1.5rem 0 0; padding: .85rem 1rem; }
  .provenance strong { color: #633a13; }

  .stat-row { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); margin: 2rem 0 0; }
  .stat { border-left: 3px solid var(--accent); padding-left: .9rem; }
  .stat-value { color: var(--navy); font: 700 2.1rem/1 Georgia, 'Times New Roman', serif; letter-spacing: -.03em; }
  .stat-label { color: var(--muted); font-size: .78rem; line-height: 1.45; margin-top: .4rem; }

  .section { margin-top: 3.2rem; }
  .section-title { align-items: center; color: var(--navy); display: flex; font-size: .7rem; font-weight: 700; gap: .8rem; letter-spacing: .15em; margin: 0 0 .5rem; text-transform: uppercase; }
  .section-title::after { background: var(--line); content: ''; flex: 1; height: 1px; }
  .section h2 { color: var(--navy); font: 700 clamp(1.4rem, 2.4vw, 1.9rem)/1.15 Georgia, 'Times New Roman', serif; letter-spacing: -.03em; margin: 0 0 .5rem; }
  .section p.lede { color: #4d5559; font-size: .95rem; line-height: 1.55; margin: 0 0 1.4rem; max-width: 760px; }

  .finding { background: var(--panel); border-left: 3px solid var(--navy); font-size: .92rem; line-height: 1.6; margin: 1.4rem 0 0; padding: 1rem 1.2rem; }
  .finding strong { color: var(--navy); }

  .grid-2 { display: grid; gap: 1.4rem; grid-template-columns: repeat(auto-fit, minmax(330px, 1fr)); }

  table.data { border-collapse: collapse; font-size: .86rem; width: 100%; }
  table.data th { border-bottom: 1px solid var(--fg); color: var(--navy); font-size: .68rem; letter-spacing: .1em; padding: 0 .7rem .5rem 0; text-align: left; text-transform: uppercase; }
  table.data td { border-bottom: 1px solid var(--line); padding: .6rem .7rem .6rem 0; vertical-align: baseline; }
  table.data td.num { font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; }
  table.data th.num { text-align: right; }
  table.data tr.top td { background: #f3ede3; font-weight: 700; }
  .rank { color: var(--accent); font-weight: 700; }

  .meter { background: var(--line); border-radius: 0 4px 4px 0; display: block; height: 11px; min-width: 2px; }
  .bar-row { align-items: center; display: flex; gap: .6rem; margin-bottom: .55rem; }
  .bar-label { color: var(--fg); flex: 0 0 15rem; font-size: .84rem; }
  .bar-val { color: var(--fg); font-size: .78rem; font-variant-numeric: tabular-nums; min-width: 2.6rem; }

  .panel { background: var(--panel); border: 1px solid var(--line); border-radius: 3px; padding: 1.3rem 1.4rem; }
  .panel h3 { color: var(--navy); font: 700 1.05rem/1.2 Georgia, 'Times New Roman', serif; margin: 0 0 .9rem; }
  .panel .cap { color: var(--muted); font-size: .74rem; line-height: 1.5; margin: 1rem 0 0; }

  .legend { color: var(--muted); display: flex; flex-wrap: wrap; font-size: .76rem; gap: 1rem; margin: 0 0 1rem; }
  .key { border-radius: 2px; display: inline-block; height: 10px; margin-right: .4rem; width: 10px; }

  @media (max-width: 560px) {
    .bar-label { flex-basis: 8rem; }
    .analytics { padding: 2rem 1rem 3rem; }
  }
`;

/* Categorical slots 1 and 2 from the validated palette, fixed order. */
const S1 = "#257de0";
const S2 = "#f47230";
const S3 = "#00b894";

export default async function AnalyticsPage() {
  const admin = await currentAnalyticsAdmin();
  // The gate. In the page rather than middleware, so it cannot be bypassed by
  // a matcher change.
  if (!admin) redirect("/analytics/sign-in?next=%2Fanalytics");

  async function signOut() {
    "use server";
    (await cookies()).delete(sessionCookie.name);
    redirect("/newspaper");
  }

  const pricing = singlePriceVsTiered();
  const ranked = rankedSegments();
  const top = ranked[0];
  const genZ = AGE_COHORTS[0];
  const over60 = AGE_COHORTS[3];
  const genZBest = bestPriceFor(genZ);
  const over60Best = bestPriceFor(over60);
  const maxLift = Math.max(...TOPIC_LIFT.flatMap((t) => [t.genZ, t.over60, t.lowIncome]));
  const atRisk = AGE_COHORTS.reduce(
    (sum, c) => sum + Math.round((c.n * (100 - c.retention12m)) / 100),
    0,
  );

  return (
    <main className="analytics">
      <style>{CSS}</style>

      <div className="analytics-head">
        <div>
          <p className="analytics-kicker">Staff only</p>
          <h1>Audience & subscriptions</h1>
        </div>
        <span className="analytics-who">
          {admin}
          <form action={signOut}>
            <button type="submit" className="signout">
              Sign out
            </button>
          </form>
        </span>
      </div>

      <p className="provenance">
        <strong>Sample data.</strong> {PANEL.fromFlashpointPanel} of these{" "}
        {PANEL.total} respondents are the synthetic panel that answered the December
        rate-decision survey; the other {PANEL.modelled} are modelled on the same shape.
        Nothing here is a measurement of real readers — it shows what this tool reports
        once real surveys are behind it.
      </p>

      <div className="stat-row">
        <div className="stat">
          <div className="stat-value">+{pricing.upliftPct}%</div>
          <div className="stat-label">
            more subscription revenue from pricing by cohort instead of one price for
            everyone
          </div>
        </div>
        <div className="stat">
          <div className="stat-value">{money(top.revenuePerThousand)}</div>
          <div className="stat-label">
            per 1,000 reached in the best segment — {top.label}
          </div>
        </div>
        <div className="stat">
          <div className="stat-value">{TRUST_PREMIUM.willingAt15Agree}%</div>
          <div className="stat-label">
            would pay $15+ among readers who trust survey-backed reporting, against{" "}
            {TRUST_PREMIUM.willingAt15Disagree}% of those who do not
          </div>
        </div>
        <div className="stat">
          <div className="stat-value">{atRisk}</div>
          <div className="stat-label">
            of {PANEL.total} say they would not still be subscribed in a year
          </div>
        </div>
      </div>

      {/* ---------------------------------------------------------------- 1 */}
      <section className="section">
        <p className="section-title">01 — What to charge</p>
        <h2>One price for everyone leaves {pricing.upliftPct}% on the table</h2>
        <p className="lede">
          Each cohort was asked what it would pay per month. Conversion alone is the
          wrong thing to read off this: the cheapest tier always converts best and can
          still earn least. The figure that decides a price is revenue per thousand
          people reached.
        </p>

        <LadderChart
          cohorts={AGE_COHORTS}
          title="Would subscribe at this monthly price"
          question="At which of these prices would you pay for Financial Autopress?"
          note={`Marked prices are the revenue-maximising tier for that cohort. Base: ${PANEL.total} respondents.`}
        />

        <div className="finding">
          <strong>Gen Z converts best and is worth least.</strong> At $5 a month{" "}
          {genZ.ladder[0]}% of Gen Z would subscribe against {over60.ladder[0]}% of the
          over-60s — but Gen Z collapses above {money(genZBest.price)}, earning{" "}
          {money(genZBest.revenuePerThousand)} per thousand, while the over-60s hold on
          to {money(over60Best.price)} and earn {money(over60Best.revenuePerThousand)}.
          The best single price is {money(pricing.bestSinglePrice)} (
          {money(pricing.singleRevenuePerThousand)} per thousand). Pricing each cohort at
          its own peak earns {money(pricing.tieredRevenuePerThousand)} — the same
          readers, {pricing.upliftPct}% more revenue.
        </div>
      </section>

      {/* ---------------------------------------------------------------- 2 */}
      <section className="section">
        <p className="section-title">02 — Who to go after</p>
        <h2>Ranked by what a thousand people reached are worth</h2>
        <p className="lede">
          Reach is the newspaper&apos;s own number — registered readers, newsletter
          signups, lapsed accounts. Everything to the right of it comes from the survey.
          Ranking by conversion or by audience size would send the budget somewhere
          else, and worse.
        </p>

        <table className="data">
          <thead>
            <tr>
              <th>#</th>
              <th>Segment</th>
              <th className="num">Reachable</th>
              <th className="num">Price</th>
              <th className="num">Convert</th>
              <th className="num">Per 1,000</th>
              <th className="num">Monthly</th>
              <th className="num">Year 1 kept</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((s, i) => (
              <tr key={s.label} className={i === 0 ? "top" : undefined}>
                <td className="rank">{i + 1}</td>
                <td>{s.label}</td>
                <td className="num">{s.reachable.toLocaleString("en-US")}</td>
                <td className="num">{money(s.price)}</td>
                <td className="num">{s.conversionPct}%</td>
                <td className="num">{money(s.revenuePerThousand)}</td>
                <td className="num">{money(s.monthlyRevenue)}</td>
                <td className="num">{money(s.retainedAnnualRevenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="finding">
          <strong>The biggest segment is not the most valuable one.</strong>{" "}
          {ranked[ranked.length - 1].label} is the largest audience here and converts at
          the highest rate, and it still ranks last —{" "}
          {money(ranked[ranked.length - 1].revenuePerThousand)} per thousand against{" "}
          {money(top.revenuePerThousand)} for {top.label}. Spend acquisition on the top
          two rows; treat the bottom row as a cheap tier that feeds the funnel rather
          than a revenue target.
        </div>
      </section>

      {/* ---------------------------------------------------------------- 3 */}
      <section className="section">
        <p className="section-title">03 — What converts them</p>
        <h2>Different cohorts subscribe for different stories</h2>
        <p className="lede">
          Lift in stated subscribe intent after reading a story of each kind. These are
          the newsroom&apos;s own trigger classes, which is the useful part: the system
          already decides what to survey, so it can be pointed at a growth goal and not
          only at what moved most.
        </p>

        <div className="panel">
          <div className="legend">
            <span>
              <span className="key" style={{ background: S1 }} />
              Gen Z (18–27)
            </span>
            <span>
              <span className="key" style={{ background: S2 }} />
              60 and over
            </span>
            <span>
              <span className="key" style={{ background: S3 }} />
              Under $50k
            </span>
          </div>

          {TOPIC_LIFT.map((t) => (
            <div key={t.topic} style={{ marginBottom: "1rem" }}>
              <div style={{ fontSize: ".84rem", marginBottom: ".3rem" }}>{t.topic}</div>
              {(
                [
                  [t.genZ, S1],
                  [t.over60, S2],
                  [t.lowIncome, S3],
                ] as const
              ).map(([value, colour], i) => (
                <div className="bar-row" key={i} style={{ marginBottom: 2 }}>
                  <span
                    className="meter"
                    style={{
                      background: colour,
                      width: `${Math.max(1, (value / maxLift) * 55)}%`,
                    }}
                  />
                  <span className="bar-val">+{value}pp</span>
                </div>
              ))}
            </div>
          ))}
          <p className="cap">
            Percentage-point lift against each cohort&apos;s own baseline intent. Base:{" "}
            {PANEL.total} respondents.
          </p>
        </div>

        <div className="finding">
          <strong>Commission against the segment you are trying to win.</strong>{" "}
          Single-stock shocks move Gen Z by +{TOPIC_LIFT[0].genZ}pp and the over-60s by
          only +{TOPIC_LIFT[0].over60}pp. Rate decisions do the reverse: +
          {TOPIC_LIFT[1].over60}pp against +{TOPIC_LIFT[1].genZ}pp. Petrol and energy
          prices are the one topic that reaches under-$50k households hardest (+
          {TOPIC_LIFT[2].lowIncome}pp) — the cohort least able to pay, and most likely to
          read a paper that covers what a fuel price does to a household budget.
        </div>
      </section>

      {/* ---------------------------------------------------------------- 4 */}
      <section className="section">
        <p className="section-title">04 — Keeping them</p>
        <h2>Retention, and why people say they would leave</h2>

        <div className="grid-2">
          <div className="panel">
            <h3>Still subscribed in 12 months</h3>
            {AGE_COHORTS.map((c) => (
              <div className="bar-row" key={c.id}>
                <span className="bar-label">{c.label}</span>
                <span
                  className="meter"
                  style={{ background: S1, width: `${c.retention12m * 0.45}%` }}
                />
                <span className="bar-val">{c.retention12m}%</span>
              </div>
            ))}
            <p className="cap">
              Stated intent, not observed churn. Gen Z is {genZ.retention12m}% against{" "}
              {over60.retention12m}% for the over-60s: the cheapest cohort to acquire is
              also the one that leaves soonest, which is the second reason not to price
              the whole paper for it.
            </p>
          </div>

          <div className="panel">
            <h3>Reasons given by those at risk</h3>
            {CHURN_REASONS.map((r) => (
              <div className="bar-row" key={r.reason}>
                <span className="bar-label">{r.reason}</span>
                <span
                  className="meter"
                  style={{ background: S2, width: `${r.pct * 1.1}%` }}
                />
                <span className="bar-val">{r.pct}%</span>
              </div>
            ))}
            <p className="cap">
              The top two are answerable: a lower tier addresses price, and{" "}
              {CHURN_REASONS[1].pct}% saying &ldquo;not enough that applies to me&rdquo;
              is a commissioning instruction, not a marketing one.
            </p>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- 5 */}
      <section className="section">
        <p className="section-title">05 — Region and income</p>
        <h2>Where the ceiling sits</h2>
        <p className="lede">
          The same ladder, cut two other ways. Both cuts say the same thing in different
          words: propensity to pay <em>something</em> and willingness to pay <em>more</em>{" "}
          are separate variables, and only the second one pays for a newsroom.
        </p>

        <div className="grid-2">
          <LadderChart
            cohorts={REGION_COHORTS}
            title="United States against Europe"
            question="At which of these prices would you pay?"
            note="European readers are likelier to pay something and far likelier to stop at the bottom tier; US readers carry the ceiling."
          />
          <LadderChart
            cohorts={INCOME_COHORTS}
            title="By household income"
            question="At which of these prices would you pay?"
            note="Under-$50k households all but disappear above $10. A student or low-income tier is what keeps them reachable at all."
          />
        </div>
      </section>

      {/* ---------------------------------------------------------------- 6 */}
      <section className="section">
        <p className="section-title">06 — The differentiator</p>
        <h2>Survey-backed reporting carries a price premium</h2>
        <div className="panel">
          <p style={{ fontSize: ".95rem", lineHeight: 1.6, margin: 0 }}>
            {TRUST_PREMIUM.agreePct}% agreed that a story with survey data behind it is
            more trustworthy than one quoting a single analyst. Among those who agreed,{" "}
            <strong>{TRUST_PREMIUM.willingAt15Agree}%</strong> would pay $15 or more.
            Among those who did not, <strong>{TRUST_PREMIUM.willingAt15Disagree}%</strong>{" "}
            would — a{" "}
            {(TRUST_PREMIUM.willingAt15Agree / TRUST_PREMIUM.willingAt15Disagree).toFixed(
              1,
            )}
            × difference.
          </p>
          <p className="cap">
            This is the one number that argues for the method rather than the topic. It
            is also the one to re-ask first with real readers, because a stated
            preference for rigour is the kind of thing people over-report.
          </p>
        </div>
      </section>
    </main>
  );
}
