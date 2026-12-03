import type { SampleChart } from "@/lib/newsroom/samples";

/**
 * Horizontal bars, one or two series.
 *
 * Built in HTML rather than SVG so the labels are real text — they wrap, they
 * scale with the reader's font size, and they are selectable.
 *
 * Colour decisions, per the validated palette:
 *  - categorical slots 1 and 2 (blue, orange), assigned in fixed order
 *  - the pair passes CVD and normal-vision separation in both modes
 *  - orange sits at 2.88:1 on the light surface, which obliges the relief rule:
 *    every bar carries a visible value label, and a table view is provided
 *  - dark values are the palette's own dark steps, not a flip
 *  - text uses text tokens, never the series colour
 */

const LIGHT = ["#257de0", "#f47230"];
const DARK = ["#338ced", "#e76624"];

export default function BarChart({ chart }: { chart: SampleChart }) {
  const twoSeries = chart.series.length > 1;
  const max = Math.max(100, ...chart.rows.flatMap((r) => r.values));

  return (
    <figure className="viz">
      <style>{`
        .viz {
          margin: 2rem 0;
          padding: 1.1rem 1.2rem 1rem;
          border: 1px solid var(--line);
          border-radius: 10px;
          background: var(--panel);
          --s1: ${LIGHT[0]};
          --s2: ${LIGHT[1]};
        }
        @media (prefers-color-scheme: dark) {
          :root:not([data-theme="light"]) .viz { --s1: ${DARK[0]}; --s2: ${DARK[1]}; }
        }
        :root[data-theme="dark"] .viz { --s1: ${DARK[0]}; --s2: ${DARK[1]}; }

        .viz-title { font-size: .95rem; margin: 0 0 .15rem; color: var(--fg); }
        .viz-q { font-size: .8rem; color: var(--muted); margin: 0 0 .9rem; font-style: italic; }
        .viz-legend { display: flex; gap: 1rem; margin: 0 0 .9rem; font-size: .78rem; color: var(--muted); }
        .viz-key { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: .35rem; }
        .viz-row { margin-bottom: .7rem; }
        .viz-label { font-size: .82rem; color: var(--fg); margin-bottom: .25rem; }
        /* 2px surface gap between adjacent bars, per the mark spec. */
        .viz-track { display: flex; flex-direction: column; gap: 2px; }
        .viz-barline { display: flex; align-items: center; gap: .5rem; }
        /* Thin mark, square at the baseline, 4px rounded at the data end. */
        .viz-bar { height: 10px; border-radius: 0 4px 4px 0; min-width: 2px; transition: opacity .12s; }
        .viz-barline:hover .viz-bar { opacity: .75; }
        .viz-val { font-size: .78rem; color: var(--fg); font-variant-numeric: tabular-nums; min-width: 2.6rem; }
        .viz-note { font-size: .72rem; color: var(--muted); margin: .8rem 0 0; }
        .viz-table { font-size: .75rem; color: var(--muted); margin-top: .6rem; }
        .viz-table table { border-collapse: collapse; margin-top: .4rem; }
        .viz-table th, .viz-table td { padding: .2rem .55rem .2rem 0; text-align: left; font-weight: 400; }
      `}</style>

      <figcaption>
        <p className="viz-title">
          <strong>{chart.title}</strong>
        </p>
        <p className="viz-q">{chart.question}</p>
      </figcaption>

      {twoSeries && (
        <div className="viz-legend">
          {chart.series.map((s, i) => (
            <span key={s}>
              <span
                className="viz-key"
                style={{ background: i === 0 ? "var(--s1)" : "var(--s2)" }}
              />
              {s}
            </span>
          ))}
        </div>
      )}

      {chart.rows.map((row) => (
        <div className="viz-row" key={row.label}>
          <div className="viz-label">{row.label}</div>
          <div className="viz-track">
            {row.values.map((v, i) => (
              <div
                className="viz-barline"
                key={i}
                title={`${twoSeries ? `${chart.series[i]}: ` : ""}${row.label} — ${v}${chart.unit}`}
              >
                <div
                  className="viz-bar"
                  style={{
                    width: `calc(${(v / max) * 100}% - 3rem)`,
                    background: i === 0 ? "var(--s1)" : "var(--s2)",
                  }}
                />
                {/* Direct label on every bar: the relief rule for the
                    low-contrast slot, and it removes the need to read a scale. */}
                <span className="viz-val">
                  {v}
                  {chart.unit}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}

      {chart.note && <p className="viz-note">{chart.note}</p>}

      <details className="viz-table">
        <summary style={{ cursor: "pointer" }}>View as table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Answer</th>
              {chart.series.map((s) => (
                <th scope="col" key={s}>
                  {s}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {chart.rows.map((r) => (
              <tr key={r.label}>
                <th scope="row">{r.label}</th>
                {r.values.map((v, i) => (
                  <td key={i}>
                    {v}
                    {chart.unit}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
