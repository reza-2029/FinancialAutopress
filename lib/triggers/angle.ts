import type { EventKind, Observation, WatchlistEntry } from "./types";

/**
 * The one-line research question handed to the survey agent.
 *
 * This layer has context the survey agent doesn't — which name moved, how far,
 * in which direction, how unusual that is — so it writes the angle rather than
 * making the agent infer one. Every angle names a cohort comparison, because a
 * reading with no split is a number, not a story.
 */
export function surveyAngle(
  o: Observation,
  w: WatchlistEntry,
  kind: EventKind,
  sigma: number,
): string {
  const move = Math.abs(o.percentChange).toFixed(1);
  const dir = o.percentChange < 0 ? "drop" : "jump";
  const unusual = sigma >= 3 ? "an unusually large" : "a";

  switch (kind) {
    case "index_move":
      return (
        `After ${unusual} ${move}% ${dir} in the S&P 500, do retail investors read this as ` +
        `a buying opportunity or the start of something worse — and does that split by age ` +
        `and by whether they hold index funds?`
      );

    case "volatility_spike":
      return (
        `Volatility jumped ${move}%. Are retail investors changing what they hold in response, ` +
        `or sitting still — and does reaction differ between those who have traded through a ` +
        `crash before and those who have not?`
      );

    case "commodity_move": {
      const weekly = o.weeklyPercentChange;
      const framing =
        weekly && Math.abs(weekly) > Math.abs(o.percentChange)
          ? `Oil has moved ${Math.abs(weekly).toFixed(1)}% over the week`
          : `Oil moved ${move}% today`;
      return (
        `${framing}. Do people expect this to reach pump prices, and does that expectation ` +
        `differ by how much they drive and by household income?`
      );
    }

    case "probability_shift": {
      const prev = o.previousValue;
      const nowPct = Math.round(o.price);
      const movement =
        prev === null || prev === undefined
          ? `now sits at ${nowPct}%`
          : `moved from ${Math.round(prev)}% to ${nowPct}%`;
      return (
        `A prediction market on "${w.name}" ${movement}. Do retail investors put the odds ` +
        `anywhere near that, do they know the market has moved, and does belief split by ` +
        `age and investing experience?`
      );
    }

    case "macro_release":
      return (
        `Following the latest ${w.name} reading, has investor confidence in the direction of ` +
        `the economy shifted — and does that differ between younger and older investors?`
      );

    default:
      return (
        `${w.name} (${w.symbol}) fell ${move}% today. Do retail investors see this as a buying ` +
        `opportunity, and does that split by age — specifically, do investors under 35 read the ` +
        `${dir} differently from those over 55?`
      ).replace("fell", o.percentChange < 0 ? "fell" : "rose");
  }
}
