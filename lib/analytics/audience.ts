/**
 * The audience dataset behind the analytics page.
 *
 * PROVENANCE, stated once and surfaced on the page: 50 of these respondents
 * are the synthetic panel that answered the December rate-decision survey. The
 * other 437 are modelled on the same shape. None of it is a measurement of
 * real readers, and the page says so where a reader can see it.
 *
 * It is laid out the way the real thing would be: raw response rates are the
 * stored facts, and every money figure is DERIVED from them below. Storing a
 * revenue number next to the rate it comes from is how a dashboard ends up
 * quietly contradicting itself after one edit.
 *
 * What a newspaper actually needs from reader research is not "engagement".
 * It is three decisions:
 *   1. what to charge, per segment — the price ladder
 *   2. whom to spend acquisition on — revenue per thousand reachable
 *   3. what to commission to convert them — topic lift
 * Everything here exists to answer one of those.
 */

export const PANEL = {
  total: 487,
  fromFlashpointPanel: 50,
  modelled: 437,
  fieldedFrom: "2026-11-04",
  fieldedTo: "2026-12-02",
} as const;

/** Monthly prices tested, in USD. */
export const PRICE_POINTS = [5, 10, 15, 20, 25] as const;

export interface Cohort {
  id: string;
  label: string;
  /** Respondents in this cohort. */
  n: number;
  /** Share who would subscribe at each price in PRICE_POINTS, 0-100. */
  ladder: number[];
  /** Still subscribed in 12 months, stated intent, 0-100. */
  retention12m: number;
  /** Trusts a survey-backed story more than an analyst quote, 0-100. */
  trustsSurveyBacked: number;
}

/**
 * Age cohorts. The ladders fall away at different rates on purpose — that
 * difference is the whole finding, and it is what a single site-wide price
 * throws away.
 */
export const AGE_COHORTS: Cohort[] = [
  {
    id: "gen-z",
    label: "Gen Z (18–27)",
    n: 118,
    ladder: [41, 22, 9, 4, 2],
    retention12m: 58,
    trustsSurveyBacked: 74,
  },
  {
    id: "millennial",
    label: "Millennial (28–43)",
    n: 156,
    ladder: [38, 29, 18, 10, 6],
    retention12m: 71,
    trustsSurveyBacked: 70,
  },
  {
    id: "gen-x",
    label: "Gen X (44–59)",
    n: 121,
    ladder: [33, 27, 21, 15, 11],
    retention12m: 83,
    trustsSurveyBacked: 64,
  },
  {
    id: "boomer",
    label: "60 and over",
    n: 92,
    ladder: [28, 25, 22, 19, 16],
    retention12m: 89,
    trustsSurveyBacked: 61,
  },
];

export const REGION_COHORTS: Cohort[] = [
  {
    id: "us",
    label: "United States",
    n: 302,
    ladder: [34, 27, 19, 13, 9],
    retention12m: 74,
    trustsSurveyBacked: 69,
  },
  {
    id: "europe",
    label: "Europe",
    n: 185,
    ladder: [39, 26, 13, 6, 3],
    retention12m: 77,
    trustsSurveyBacked: 66,
  },
];

export const INCOME_COHORTS: Cohort[] = [
  {
    id: "low",
    label: "Under $50k",
    n: 149,
    ladder: [31, 14, 5, 2, 1],
    retention12m: 61,
    trustsSurveyBacked: 72,
  },
  {
    id: "mid",
    label: "$50k–$100k",
    n: 203,
    ladder: [37, 28, 16, 8, 4],
    retention12m: 75,
    trustsSurveyBacked: 68,
  },
  {
    id: "high",
    label: "$100k and over",
    n: 135,
    ladder: [35, 31, 26, 21, 17],
    retention12m: 86,
    trustsSurveyBacked: 63,
  },
];

/**
 * Revenue per 1,000 reachable people at a given price — the number that
 * decides what to charge. Conversion alone is the wrong metric: the cheapest
 * price always converts best and can still earn least.
 */
export function revenuePerThousand(conversionPct: number, price: number): number {
  return Math.round((conversionPct / 100) * price * 1000);
}

export interface BestPrice {
  price: number;
  conversionPct: number;
  revenuePerThousand: number;
}

/** The price point on a cohort's ladder that earns the most. */
export function bestPriceFor(cohort: Cohort): BestPrice {
  let best: BestPrice = { price: 0, conversionPct: 0, revenuePerThousand: -1 };
  PRICE_POINTS.forEach((price, i) => {
    const conversionPct = cohort.ladder[i];
    const rev = revenuePerThousand(conversionPct, price);
    if (rev > best.revenuePerThousand) {
      best = { price, conversionPct, revenuePerThousand: rev };
    }
  });
  return best;
}

/**
 * What a single site-wide price earns across the age cohorts, weighted by how
 * many respondents each holds — the comparison that makes the case for tiers.
 */
export function blendedRevenueAt(price: number, cohorts: Cohort[] = AGE_COHORTS): number {
  const i = PRICE_POINTS.indexOf(price as (typeof PRICE_POINTS)[number]);
  if (i < 0) return 0;
  const people = cohorts.reduce((sum, c) => sum + c.n, 0);
  const weighted = cohorts.reduce(
    (sum, c) => sum + revenuePerThousand(c.ladder[i], price) * c.n,
    0,
  );
  return Math.round(weighted / people);
}

/** The best single price, and what tiering adds on top of it. */
export function singlePriceVsTiered(cohorts: Cohort[] = AGE_COHORTS) {
  const people = cohorts.reduce((sum, c) => sum + c.n, 0);

  let bestSingle = { price: 0, revenuePerThousand: -1 };
  for (const price of PRICE_POINTS) {
    const rev = blendedRevenueAt(price, cohorts);
    if (rev > bestSingle.revenuePerThousand) {
      bestSingle = { price, revenuePerThousand: rev };
    }
  }

  const tiered = Math.round(
    cohorts.reduce((sum, c) => sum + bestPriceFor(c).revenuePerThousand * c.n, 0) / people,
  );

  return {
    bestSinglePrice: bestSingle.price,
    singleRevenuePerThousand: bestSingle.revenuePerThousand,
    tieredRevenuePerThousand: tiered,
    upliftPct: Math.round(((tiered - bestSingle.revenuePerThousand) / bestSingle.revenuePerThousand) * 100),
  };
}

/**
 * Acquisition targets. `reachable` is the newspaper's own estimate of how many
 * people it can put an offer in front of — registered readers, newsletter
 * subscribers, lapsed accounts. It is the one figure here that would come from
 * the newspaper's own systems rather than from a survey, and it is sized for a
 * regional title (~32,000 reachable in all), not a national one.
 */
export interface Segment {
  label: string;
  n: number;
  reachable: number;
  price: number;
  conversionPct: number;
  retention12m: number;
}

export const SEGMENTS: Segment[] = [
  { label: "US · Gen X · $100k+", n: 41, reachable: 4_000, price: 20, conversionPct: 34, retention12m: 86 },
  { label: "US · 60+ · $50–100k", n: 38, reachable: 5_200, price: 20, conversionPct: 29, retention12m: 90 },
  { label: "Europe · Millennial · $100k+", n: 34, reachable: 3_100, price: 15, conversionPct: 31, retention12m: 79 },
  { label: "Europe · 60+ · $50–100k", n: 29, reachable: 2_800, price: 15, conversionPct: 26, retention12m: 88 },
  { label: "US · Millennial · $50–100k", n: 57, reachable: 7_600, price: 10, conversionPct: 27, retention12m: 72 },
  { label: "US · Gen Z · under $50k", n: 63, reachable: 9_500, price: 5, conversionPct: 38, retention12m: 54 },
];

export interface RankedSegment extends Segment {
  revenuePerThousand: number;
  monthlyRevenue: number;
  /** Revenue still running after a year, at the stated retention. */
  retainedAnnualRevenue: number;
}

/** Segments ranked by what they are worth per thousand people reached. */
export function rankedSegments(): RankedSegment[] {
  return SEGMENTS.map((s) => {
    const perThousand = revenuePerThousand(s.conversionPct, s.price);
    const monthlyRevenue = Math.round((s.conversionPct / 100) * s.reachable * s.price);
    return {
      ...s,
      revenuePerThousand: perThousand,
      monthlyRevenue,
      retainedAnnualRevenue: Math.round(monthlyRevenue * 12 * (s.retention12m / 100)),
    };
  }).sort((a, b) => b.revenuePerThousand - a.revenuePerThousand);
}

/**
 * Which kinds of story moved people to say they would subscribe.
 *
 * These are OUR trigger classes, which is the point: the trigger layer already
 * decides what to survey, so it can be aimed at a growth goal rather than only
 * at newsworthiness.
 */
export interface TopicLift {
  topic: string;
  triggerKind: string;
  /** Percentage-point lift in stated subscribe intent, by cohort. */
  genZ: number;
  over60: number;
  lowIncome: number;
}

export const TOPIC_LIFT: TopicLift[] = [
  { topic: "Single-stock shocks", triggerKind: "single_stock_shock", genZ: 21, over60: 6, lowIncome: 9 },
  { topic: "Interest rates and the Fed", triggerKind: "macro_release", genZ: 4, over60: 18, lowIncome: 11 },
  { topic: "Petrol and energy prices", triggerKind: "commodity_move", genZ: 7, over60: 12, lowIncome: 15 },
  { topic: "Election and policy odds", triggerKind: "probability_shift", genZ: 12, over60: 9, lowIncome: 6 },
  { topic: "Market-wide selloffs", triggerKind: "index_move", genZ: 11, over60: 13, lowIncome: 10 },
];

/** Why subscribers say they would leave. Shares of those at risk. */
export const CHURN_REASONS = [
  { reason: "Too expensive for what I read", pct: 34 },
  { reason: "Not enough that applies to me", pct: 24 },
  { reason: "I can get the same free elsewhere", pct: 21 },
  { reason: "I never got round to reading it", pct: 15 },
  { reason: "Something else", pct: 6 },
];

/**
 * The trust premium: readers who say survey-backed reporting is more credible
 * than an analyst quote, against those who do not.
 */
export const TRUST_PREMIUM = {
  agreePct: 68,
  /** Would pay at $15+ among those who agree, and among those who do not. */
  willingAt15Agree: 24,
  willingAt15Disagree: 9,
} as const;
