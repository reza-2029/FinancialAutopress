import { inertSalienceModel, type SalienceModel } from "@/lib/learning/salience";
import { logOddsShift } from "./odds";
import type {
  EventKind,
  History,
  Observation,
  Scored,
  WatchlistEntry,
} from "./types";

export function clamp01(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return Math.max(0, Math.min(1, x));
}

const round1 = (x: number) => Math.round(x * 10) / 10;

export function kindFor(w: WatchlistEntry): EventKind {
  switch (w.assetClass) {
    case "index":
      return "index_move";
    case "volatility":
      return "volatility_spike";
    case "commodity":
      return "commodity_move";
    case "prediction":
      return "probability_shift";
    default:
      return "single_stock_shock";
  }
}

/**
 * Newsworthiness, 0-100. Fires above the configured cut.
 *
 * The whole point is that this is a pure function of plain objects: it makes the
 * backtest possible, the unit tests trivial, and lets the simulate endpoint run
 * the genuine path rather than a parallel fake.
 */
export interface ScoreOptions {
  /**
   * The yield learner. Omitted, or inert, the scorer behaves exactly as the
   * hand-set tiers say — which is what every backtest and unit test written
   * before the learner existed still expects.
   */
  model?: SalienceModel;
}

export function scoreEvent(
  o: Observation,
  w: WatchlistEntry,
  h: History,
  opts: ScoreOptions = {},
): Scored {
  const absMove = Math.abs(o.percentChange);
  const sigma = w.sigma20dPct > 0 ? absMove / w.sigma20dPct : 0;

  let magnitude: number;
  let salience: number;

  switch (w.assetClass) {
    case "volatility":
      // VIX vol-of-vol makes sigma meaningless — score the raw move.
      // 8% -> 0, 25% -> 40.
      magnitude = clamp01((absMove - 8) / 17) * 40;
      salience = 25;
      break;

    case "index":
      // A 2-sigma index move is a bigger deal than a 2-sigma single stock move,
      // so the gate opens earlier. 1.0 sigma -> 0, 3.0 sigma -> 40.
      magnitude = clamp01((sigma - 1.0) / 2.0) * 40;
      salience = 25;
      break;

    case "prediction": {
      // Scored on log-odds, not points, and with no sigma: the logit shift is
      // already scale-free. 0.3 is noise, 1.5 is a near-reversal.
      const prev = o.previousValue;
      if (prev === null || prev === undefined) {
        magnitude = 0; // first sighting — no baseline to diff against
      } else {
        const shift = Math.abs(logOddsShift(o.price, prev));
        magnitude = clamp01((shift - 0.3) / 1.2) * 40;
      }
      salience = w.tier === 1 ? 25 : 15;
      break;
    }

    case "commodity": {
      // Oil stories are often cumulative rather than single-day, so take
      // whichever of the two framings is more newsworthy.
      const daily = clamp01((sigma - 1.5) / 2.5);
      const weekly = clamp01((Math.abs(o.weeklyPercentChange ?? 0) - 8) / 8);
      magnitude = Math.max(daily, weekly) * 40;
      salience = 20;
      break;
    }

    default:
      // 1.5 sigma -> 0, 4.0 sigma -> 40.
      magnitude = clamp01((sigma - 1.5) / 2.5) * 40;
      salience = w.tier === 1 ? 25 : w.tier === 2 ? 15 : 5;
  }

  // The learned correction to the hand-set prior. Bounded by the learner's own
  // drift cap, so a topic that has reliably produced disagreement rises a
  // little and one that has reliably produced unanimity falls a little, but
  // neither can escape the tier structure entirely.
  //
  // Clamped so salience stays non-negative: a topic can be dull, not harmful.
  const model = opts.model ?? inertSalienceModel;
  const rawAdjustment = model.adjustmentFor(w.symbol, w.sector, w.assetClass);
  const salienceAdjustment = Math.max(-salience, rawAdjustment);
  salience += salienceAdjustment;

  // Day-N decay: the fourth day of a selloff is not news. consecutiveDaysMoving
  // counts PRIOR sessions, so a fresh move pays the full 20.
  const novelty = 20 * Math.pow(0.5, Math.max(0, h.consecutiveDaysMoving));

  // The editorial term: push the system to survey where it has the least data,
  // not only where price moved most. Never surveyed counts as maximally stale.
  const staleness = h.daysSinceLastSurvey ?? 14;
  const opinionGap = clamp01(staleness / 14) * 10;

  // Drops out-poll rallies — readers have stronger opinions about losses. For a
  // prediction market neither direction is inherently the story, so it scores 0.
  const direction =
    w.assetClass === "prediction" ? 0 : o.percentChange < 0 ? 5 : 0;

  return {
    score: round1(magnitude + salience + novelty + opinionGap + direction),
    components: {
      magnitude: round1(magnitude),
      salience: round1(salience),
      novelty: round1(novelty),
      opinionGap: round1(opinionGap),
      direction: round1(direction),
      salienceAdjustment: round1(salienceAdjustment),
    },
    sigma: Math.round(sigma * 100) / 100,
    kind: kindFor(w),
  };
}
