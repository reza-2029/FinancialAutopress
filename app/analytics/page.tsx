import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { currentAnalyticsAdmin, sessionCookie } from "@/lib/analytics-auth";
import {
  AGE_COHORTS,
  PRICE_POINTS,
  CHURN_REASONS,
  INCOME_COHORTS,
  PANEL,
  REGION_COHORTS,
  TOPIC_LIFT,
  bestPriceFor,
  rankedSegments,
  singlePriceVsTiered,
} from "@/lib/analytics/audience";

// Never prerender: what this page shows depends on the request's session.
export const dynamic = "force-dynamic";

const money = (n: number) => `$${n.toLocaleString("en-US")}`;

/* Categorical slots 1 and 2 from the validated palette, in fixed order. */
const S1 = "#257de0";
const S2 = "#f47230";

const CSS = `
  .an { max-width: 980px; margin: 0 auto; padding: 3rem 1.5rem 4rem; }
  .an-head { align-items: baseline; border-bottom: 1px solid var(--fg); display: flex; flex-wrap: wrap; gap: 1rem; justify-content: space-between; padding-bottom: 1.1rem; }
  .an-head h1 { color: var(--navy); font: 700 clamp(1.9rem, 3.6vw, 2.6rem)/1 Georgia, 'Times New Roman', serif; letter-spacing: -.04em; margin: 0; }
  .an-kicker { color: var(--accent); font-size: .68rem; font-weight: 700; letter-spacing: .2em; margin: 0 0 .5rem; text-transform: uppercase; }
  .an-who { color: var(--muted); font-size: .7rem; letter-spacing: .08em; text-transform: uppercase; }
  .an-who form { display: inline; }
  .signout { background: none; border: 0; color: var(--accent); cursor: pointer; font: inherit; font-size: .7rem; font-weight: 700; letter-spacing: .08em; padding: 0 0 0 .8rem; text-transform: uppercase; }
  .signout:hover { text-decoration: underline; }
  .source { color: var(--muted); font-size: .74rem; letter-spacing: .08em; margin: 1rem 0 0; text-transform: uppercase; }

  .stats { display: grid; gap: 1.2rem; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); margin: 2rem 0 0; }
  .stat { border-left: 3px solid var(--accent); padding-left: .9rem; }
  .stat b { color: var(--navy); display: block; font: 700 2.3rem/1 Georgia, 'Times New Roman', serif; letter-spacing: -.03em; }
  .stat span { color: var(--muted); display: block; font-size: .82rem; line-height: 1.45; margin-top: .45rem; }

  .sec { margin-top: 3rem; }
  .sec h2 { color: var(--navy); font: 700 1.5rem/1.2 Georgia, 'Times New Roman', serif; letter-spacing: -.03em; margin: 0 0 .35rem; }
  .sec > p { color: #4d5559; font-size: .9rem; line-height: 1.55; margin: 0 0 1.3rem; max-width: 680px; }

  .panel { background: var(--panel); border: 1px solid var(--line); border-radius: 3px; padding: 1.4rem; }
  .pair { margin-bottom: 1.4rem; }
  .pair:last-child { margin-bottom: 0; }
  .pair-q { color: var(--navy); font-size: .8rem; font-weight: 700; letter-spacing: .08em; margin-bottom: .6rem; text-transform: uppercase; }
  .row { align-items: center; display: flex; gap: .7rem; margin-bottom: 4px; }
  .row-label { color: var(--fg); flex: 0 0 11rem; font-size: .86rem; }
  .bar { border-radius: 0 4px 4px 0; height: 12px; min-width: 2px; }
  .row-val { color: var(--fg); font-size: .82rem; font-variant-numeric: tabular-nums; min-width: 2.5rem; }
  .gap { color: var(--accent); font-size: .78rem; font-weight: 700; margin-top: .35rem; }

  table.t { border-collapse: collapse; font-size: .88rem; width: 100%; }
  table.t th { border-bottom: 1px solid var(--fg); color: var(--navy); font-size: .68rem; letter-spacing: .1em; padding: 0 .7rem .5rem 0; text-align: left; text-transform: uppercase; }
  table.t td { border-bottom: 1px solid var(--line); padding: .65rem .7rem; vertical-align: baseline; }
  table.t td:first-child, table.t th:first-child { padding-left: 0; }
  table.t td.n, table.t th.n { font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; }

  .advice { counter-reset: step; list-style: none; margin: 0; padding: 0; }
  .advice li { border-left: 3px solid var(--navy); margin-bottom: 1rem; padding: .2rem 0 .2rem 1rem; }
  .advice li::before { color: var(--accent); content: "0" counter(step); counter-increment: step; display: block; font-size: .7rem; font-weight: 700; letter-spacing: .1em; margin-bottom: .2rem; }
  .advice b { color: var(--navy); display: block; font-size: 1rem; margin-bottom: .2rem; }
  .advice span { color: #4d5559; font-size: .88rem; line-height: 1.55; }

  @media (max-width: 560px) {
    .an { padding: 2rem 1rem 3rem; }
    .row-label { flex-basis: 7.5rem; font-size: .8rem; }
  }
`;

/** Two bars, one question. The only chart shape on the page, used three times. */
function Pair({
  question,
  a,
  b,
  note,
}: {
  question: string;
  a: { label: string; value: number };
  b: { label: string; value: number };
  note: string;
}) {
  const max = Math.max(a.value, b.value, 1);
  return (
    <div className="pair">
      <div className="pair-q">{question}</div>
      {[
        { ...a, colour: S1 },
        { ...b, colour: S2 },
      ].map((d) => (
        <div className="row" key={d.label}>
          <span className="row-label">{d.label}</span>
          {/* Every bar carries its value as text: the palette's light-mode
              contrast obliges the relief rule. */}
          <span
            className="bar"
            style={{ background: d.colour, width: `${(d.value / max) * 55}%` }}
          />
          <span className="row-val">{d.value}%</span>
        </div>
      ))}
      <p className="gap">{note}</p>
    </div>
  );
}

export default async function AnalyticsPage() {
  const admin = await currentAnalyticsAdmin();
  if (!admin) redirect("/analytics/sign-in?next=%2Fanalytics");

  async function signOut() {
    "use server";
    (await cookies()).delete(sessionCookie.name);
    redirect("/newspaper");
  }

  const pricing = singlePriceVsTiered();
  const top3 = rankedSegments().slice(0, 3);
  const [genZ, , , over60] = AGE_COHORTS;
  const [us, europe] = REGION_COHORTS;
  const [low, , high] = INCOME_COHORTS;

  // Index 2 of every ladder is $15 a month, and it is the right question to
  // ask. At $10 the age cohorts sit within three points of each other, so the
  // chart would show near-identical bars under a headline claiming a gap. The
  // cohorts separate at a full price, which is also the price being argued
  // about.
  const AT = 2;
  const AT_PRICE = PRICE_POINTS[AT];
  const genZBest = bestPriceFor(genZ);
  const over60Best = bestPriceFor(over60);

  return (
    <main className="an">
      <style>{CSS}</style>

      <div className="an-head">
        <div>
          <p className="an-kicker">Staff only</p>
          <h1>Who will pay, and for what</h1>
        </div>
        <span className="an-who">
          {admin}
          <form action={signOut}>
            <button type="submit" className="signout">
              Sign out
            </button>
          </form>
        </span>
      </div>

      <p className="source">
        From synthetic datasets · {PANEL.total} respondents
      </p>

      <div className="stats">
        <div className="stat">
          <b>+{pricing.upliftPct}%</b>
          <span>more revenue from two price tiers instead of one</span>
        </div>
        <div className="stat">
          <b>{money(over60Best.price)}</b>
          <span>what readers over 60 will pay — against {money(genZBest.price)} for Gen Z</span>
        </div>
        <div className="stat">
          <b>{genZ.retention12m}%</b>
          <span>of Gen Z expect to still subscribe in a year, against {over60.retention12m}% of the over-60s</span>
        </div>
      </div>

      {/* ------------------------------------------------------------- 1 */}
      <section className="sec">
        <h2>Who will pay {money(AT_PRICE)} a month</h2>
        <p>
          The same question, cut three ways. Each pair is one comparison, so the gap is
          the finding.
        </p>

        <div className="panel">
          <Pair
            question="By age"
            a={{ label: genZ.label, value: genZ.ladder[AT] }}
            b={{ label: over60.label, value: over60.ladder[AT] }}
            note={`Two and a half times as many. Gen Z all but disappears above ${money(genZBest.price)} — it is the cheap tier, not the full-price one.`}
          />
          <Pair
            question="By region"
            a={{ label: us.label, value: us.ladder[AT] }}
            b={{ label: europe.label, value: europe.ladder[AT] }}
            note="European readers are likelier to pay something, but they stop at the bottom tier. The US carries the ceiling."
          />
          <Pair
            question="By household income"
            a={{ label: high.label, value: high.ladder[AT] }}
            b={{ label: low.label, value: low.ladder[AT] }}
            note={`A five-fold gap, the widest of the three. Under-$50k households are reachable only on a cheap tier.`}
          />
        </div>
      </section>

      {/* ------------------------------------------------------------- 2 */}
      <section className="sec">
        <h2>Where the money is</h2>
        <p>
          The three best groups to spend acquisition on, ranked by what a thousand
          people reached are worth — not by how many convert.
        </p>

        <table className="t">
          <thead>
            <tr>
              <th>Group</th>
              <th className="n">Price</th>
              <th className="n">Would subscribe</th>
              <th className="n">Revenue a month</th>
            </tr>
          </thead>
          <tbody>
            {top3.map((s) => (
              <tr key={s.label}>
                <td>{s.label}</td>
                <td className="n">{money(s.price)}</td>
                <td className="n">{s.conversionPct}%</td>
                <td className="n">{money(s.monthlyRevenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* ------------------------------------------------------------- 3 */}
      <section className="sec">
        <h2>What makes each group subscribe</h2>
        <p>
          How much more likely each group is to subscribe after reading that kind of
          story. These are the triggers the newsroom already watches.
        </p>

        <table className="t">
          <thead>
            <tr>
              <th>Story</th>
              <th>Works best on</th>
              <th className="n">Lift</th>
            </tr>
          </thead>
          <tbody>
            {TOPIC_LIFT.map((t) => {
              const best = [
                { who: "Gen Z", v: t.genZ },
                { who: "Over 60", v: t.over60 },
                { who: "Under $50k", v: t.lowIncome },
              ].sort((x, y) => y.v - x.v)[0];
              return (
                <tr key={t.topic}>
                  <td>{t.topic}</td>
                  <td>{best.who}</td>
                  <td className="n">+{best.v} pts</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {/* ------------------------------------------------------------- 4 */}
      <section className="sec">
        <h2>What we would do</h2>
        <ol className="advice">
          <li>
            <b>Charge two prices, not one.</b>
            <span>
              {money(genZBest.price)} and {money(over60Best.price)}. The same readers
              produce {pricing.upliftPct}% more revenue, because one price is either too
              high for the young or too cheap for the old.
            </span>
          </li>
          <li>
            <b>Spend acquisition on {top3[0].label}.</b>
            <span>
              Worth {money(top3[0].revenuePerThousand)} per thousand reached. Gen Z
              converts at the highest rate of any group and is worth the least, so treat
              it as a cheap tier that feeds the funnel rather than a revenue target.
            </span>
          </li>
          <li>
            <b>Commission for the group you are trying to win.</b>
            <span>
              Stock shocks bring in Gen Z, rate decisions bring in the over-60s, energy
              prices reach low-income households. The newsroom can be pointed at whichever
              group it needs next.
            </span>
          </li>
          <li>
            <b>Fix the retention problem at the bottom tier.</b>
            <span>
              Only {genZ.retention12m}% of Gen Z expect to stay a year, and the reason
              given most often is &ldquo;{CHURN_REASONS[0].reason}&rdquo; (
              {CHURN_REASONS[0].pct}%). A cheaper tier is the answer to that, not more
              marketing.
            </span>
          </li>
        </ol>
      </section>
    </main>
  );
}
