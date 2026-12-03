import type { Cohort } from "@/lib/analytics/audience";
import { PRICE_POINTS, bestPriceFor } from "@/lib/analytics/audience";

/**
 * A demand curve per cohort, drawn as grouped bars.
 *
 * Colour, per the validated palette: categorical slots 1-4 assigned in fixed
 * order, never cycled. The four-colour set passes the lightness band, chroma
 * floor, CVD separation (worst adjacent pair ΔE 11.8 protan) and the
 * normal-vision floor in both modes. Light mode fails contrast-vs-surface,
 * which obliges the relief rule — so every bar carries its value as text and a
 * table view sits underneath.
 */
const LIGHT = ["#257de0", "#f47230", "#00b894", "#f2a600"];
const DARK = ["#338ced", "#e76624", "#00a888", "#d28e05"];

export default function LadderChart({
  cohorts,
  title,
  question,
  note,
}: {
  cohorts: Cohort[];
  title: string;
  question: string;
  note?: string;
}) {
  // One scale for every group. The highest rate anywhere sets it, so bars are
  // comparable across prices as well as within them.
  const max = Math.max(...cohorts.flatMap((c) => c.ladder));

  return (
    <figure className="ladder">
      <style>{`
        .ladder {
          background: var(--panel); border: 1px solid var(--line); border-radius: 3px;
          margin: 0; padding: 1.3rem 1.4rem 1.1rem;
          ${LIGHT.map((c, i) => `--s${i + 1}: ${c};`).join(" ")}
        }
        :root[data-theme="dark"] .ladder { ${DARK.map((c, i) => `--s${i + 1}: ${c};`).join(" ")} }
        .ladder-title { color: var(--navy); font: 700 1.05rem/1.2 Georgia, 'Times New Roman', serif; margin: 0 0 .2rem; }
        .ladder-q { color: var(--muted); font-size: .82rem; font-style: italic; margin: 0 0 1rem; }
        .ladder-legend { display: flex; flex-wrap: wrap; gap: 1rem; margin: 0 0 1.1rem; font-size: .76rem; color: var(--muted); }
        .ladder-key { border-radius: 2px; display: inline-block; height: 10px; margin-right: .4rem; width: 10px; }
        .ladder-group { margin-bottom: 1.1rem; }
        .ladder-price { color: var(--fg); font-size: .8rem; font-weight: 700; margin-bottom: .35rem; }
        /* 2px surface gap between adjacent bars, per the mark spec. */
        .ladder-bars { display: flex; flex-direction: column; gap: 2px; }
        .ladder-line { align-items: center; display: flex; gap: .5rem; }
        /* Thin mark, square at the baseline, 4px rounded at the data end. */
        .ladder-bar { border-radius: 0 4px 4px 0; height: 11px; min-width: 2px; }
        .ladder-val { color: var(--fg); font-size: .76rem; font-variant-numeric: tabular-nums; min-width: 2.4rem; }
        .ladder-best { color: var(--accent); font-size: .7rem; font-weight: 700; letter-spacing: .06em; margin-left: .3rem; text-transform: uppercase; }
        .ladder-note { color: var(--muted); font-size: .74rem; line-height: 1.5; margin: .9rem 0 0; }
        .ladder-table { color: var(--muted); font-size: .74rem; margin-top: .7rem; }
        .ladder-table table { border-collapse: collapse; margin-top: .5rem; }
        .ladder-table th, .ladder-table td { padding: .2rem .8rem .2rem 0; text-align: left; font-weight: 400; }
        .ladder-table th { color: var(--fg); font-weight: 700; }
      `}</style>

      <p className="ladder-title">{title}</p>
      <p className="ladder-q">{question}</p>

      {/* Identity is never colour alone: a legend is always present, and every
          bar is labelled with its value. */}
      <div className="ladder-legend">
        {cohorts.map((c, i) => (
          <span key={c.id}>
            <span className="ladder-key" style={{ background: `var(--s${i + 1})` }} />
            {c.label}
          </span>
        ))}
      </div>

      {PRICE_POINTS.map((price, pi) => (
        <div className="ladder-group" key={price}>
          <div className="ladder-price">${price} a month</div>
          <div className="ladder-bars">
            {cohorts.map((c, ci) => {
              const value = c.ladder[pi];
              const isBest = bestPriceFor(c).price === price;
              return (
                <div className="ladder-line" key={c.id}>
                  <span
                    className="ladder-bar"
                    style={{
                      background: `var(--s${ci + 1})`,
                      width: `${Math.max(1, (value / max) * 62)}%`,
                    }}
                  />
                  <span className="ladder-val">{value}%</span>
                  {isBest && <span className="ladder-best">best for {c.label}</span>}
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {note && <p className="ladder-note">{note}</p>}

      <details className="ladder-table">
        <summary>View as table</summary>
        <table>
          <thead>
            <tr>
              <th>Price</th>
              {cohorts.map((c) => (
                <th key={c.id}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PRICE_POINTS.map((price, pi) => (
              <tr key={price}>
                <td>${price}</td>
                {cohorts.map((c) => (
                  <td key={c.id}>{c.ladder[pi]}%</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
