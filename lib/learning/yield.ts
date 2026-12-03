/**
 * Story yield: how good a story a fired event actually turned out to be.
 *
 * The scorer guesses newsworthiness from price movement, before anyone has been
 * asked anything. This is the grade that comes back afterwards, and the three
 * signals it is built from are already in every set of survey results we pay
 * for — no extra instrument, no extra spend.
 *
 * What it measures is whether a real disagreement existed. It is NOT a measure
 * of reader demand: the respondents are market participants, not our audience.
 * Keep those two ideas apart — a topic can be substantive and unpopular, and
 * that is still worth publishing.
 */
import type { Crosstab, ParsedResults, Question } from "./parse-results";

export interface YieldSignals {
  /** Median distance-from-unanimous across substantive questions, 0..1. */
  dispersion: number | null;
  /** Largest defensible between-cohort spread, 0..1. */
  cohortGap: number | null;
  /** Completion, penalised by screen-out, 0..1. */
  engagement: number | null;
}

export interface YieldResult extends YieldSignals {
  /** The composite, 0..1. */
  yield: number;
  /** Which terms contributed. A missing term is renormalised away, not zeroed. */
  termsPresent: ("dispersion" | "cohortGap" | "engagement")[];
  entrants: number | null;
  completes: number | null;
  screenedOut: number | null;
  questionsUsed: number;
}

/**
 * The cohort gap is the product, so it carries the most weight. Engagement is a
 * hygiene check rather than a quality signal — it catches a mistargeted panel,
 * but a high completion rate on a boring question is not a good story.
 */
export const WEIGHTS = {
  cohortGap: 0.5,
  dispersion: 0.3,
  engagement: 0.2,
} as const;

/** A cohort cell this thin cannot support a claim, so it cannot support a score. */
export const MIN_CELL_N = 8;

/**
 * How far the answers are from unanimous, as the modal answer's share scaled
 * against the most even split the question allows.
 *
 * 1.0 = a perfectly even split, 0 = unanimous, for ANY number of options.
 *
 * Normalised Shannon entropy is the more obvious choice and is wrong here: the
 * same real split scores very differently depending on how many options were
 * offered. A 90/10 result reads 0.47 on a two-option question and 0.20 on a
 * five-option one, because the unchosen options inflate the denominator. We
 * take the median across questions a survey platform wrote for us, so a measure
 * that tracks question FORMAT rather than disagreement would make the median
 * meaningless. Mode share is blunter about the shape of the distribution and
 * far more stable across formats, which is the trade we want.
 *
 * Unanimity is what we are really detecting: it means the event produced no
 * disagreement, and therefore no story, however far the price moved.
 */
export function dispersionOf(counts: number[]): number | null {
  const kept = counts.filter((n) => Number.isFinite(n) && n >= 0);
  const total = kept.reduce((s, n) => s + n, 0);
  // With fewer than two offered options there is nothing to disagree about.
  if (total <= 0 || kept.length < 2) return null;

  const modeShare = Math.max(...kept) / total;
  const evenShare = 1 / kept.length;
  // The most even split possible leaves 1 - 1/k above the modal share; scaling
  // by it is what makes the result independent of the option count.
  const span = 1 - evenShare;
  if (span <= 0) return null;
  return clamp01((1 - modeShare) / span);
}

/**
 * The largest share difference any single answer shows between two cohorts,
 * ignoring cells too thin to claim anything from.
 *
 * Example: 60% of under-35s pick "buy the dip" against 20% of over-55s -> 0.40.
 * That is the sentence the article is actually built on.
 */
export function cohortGapOf(crosstab: Crosstab, minCellN = MIN_CELL_N): number | null {
  // Per cohort: its base, and the share each answer took within it.
  const shares = new Map<string, Map<string, number>>();
  for (const [cohort, byOption] of crosstab.cells) {
    const base = [...byOption.values()].reduce((s, n) => s + n, 0);
    if (base < minCellN) continue;
    const per = new Map<string, number>();
    for (const [option, n] of byOption) per.set(option, n / base);
    shares.set(cohort, per);
  }
  if (shares.size < 2) return null;

  const options = new Set<string>();
  for (const per of shares.values()) for (const o of per.keys()) options.add(o);

  let widest = 0;
  for (const option of options) {
    let lo = Number.POSITIVE_INFINITY;
    let hi = Number.NEGATIVE_INFINITY;
    for (const per of shares.values()) {
      // A cohort that never picked an option took 0% of it, not "no data".
      const share = per.get(option) ?? 0;
      lo = Math.min(lo, share);
      hi = Math.max(hi, share);
    }
    if (Number.isFinite(lo) && Number.isFinite(hi)) widest = Math.max(widest, hi - lo);
  }
  return clamp01(widest);
}

/**
 * Completion among the eligible, discounted by how many were not eligible.
 *
 * The two must not be conflated: a respondent who abandons the survey is bored,
 * one who fails the screener was simply the wrong person to ask. A high
 * screen-out rate means the panel was mistargeted, which is our error, not a
 * verdict on the event.
 */
export function engagementOf(
  entrants: number | null,
  completes: number | null,
  screenedOut: number | null,
): number | null {
  if (!entrants || entrants <= 0) return null;
  const dq = screenedOut ?? 0;
  const eligible = entrants - dq;
  if (eligible <= 0) return 0;
  const done = completes ?? eligible;
  const completion = clamp01(done / eligible);
  const screenPenalty = 1 - clamp01(dq / entrants);
  return clamp01(completion * screenPenalty);
}

/** Questions that carry an opinion: not the screener, not a demographic axis. */
export function substantiveQuestions(questions: Question[]): Question[] {
  return questions.filter((q) => !q.isScreener && !q.isDemographic && q.base > 0);
}

function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function clamp01(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return Math.max(0, Math.min(1, x));
}

const round3 = (x: number) => Math.round(x * 1000) / 1000;

/**
 * Grades one survey.
 *
 * Every term is optional, because the results we get back are not always
 * complete — crosstabs in particular only appear if the results brief asked for
 * them. A missing term is renormalised out of the weighting rather than scored
 * as zero: "we could not measure the cohort gap" must not read as "there was no
 * cohort gap", or the learner would punish every event we failed to ask about
 * properly.
 */
export function storyYield(parsed: ParsedResults): YieldResult {
  const substantive = substantiveQuestions(parsed.questions);

  const dispersions = substantive
    .map((q) => dispersionOf(q.options.filter((o) => !o.disqualified).map((o) => o.n)))
    .filter((d): d is number => d !== null);

  // The median, not the max: one freak question should not carry a whole story,
  // and the max would reward a survey with many bad questions and one good one.
  const dispersion = median(dispersions);

  // The best split found anywhere — here the max IS right, because one strong
  // cohort difference is a publishable finding on its own.
  const gaps: number[] = [];
  for (const q of substantive) {
    for (const ct of q.crosstabs) {
      const g = cohortGapOf(ct);
      if (g !== null) gaps.push(g);
    }
  }
  const cohortGap = gaps.length > 0 ? Math.max(...gaps) : null;

  const engagement = engagementOf(parsed.entrants, parsed.completes, parsed.screenedOut);

  const terms: YieldResult["termsPresent"] = [];
  let weighted = 0;
  let weight = 0;
  if (cohortGap !== null) {
    weighted += WEIGHTS.cohortGap * cohortGap;
    weight += WEIGHTS.cohortGap;
    terms.push("cohortGap");
  }
  if (dispersion !== null) {
    weighted += WEIGHTS.dispersion * dispersion;
    weight += WEIGHTS.dispersion;
    terms.push("dispersion");
  }
  if (engagement !== null) {
    weighted += WEIGHTS.engagement * engagement;
    weight += WEIGHTS.engagement;
    terms.push("engagement");
  }

  return {
    dispersion: dispersion === null ? null : round3(dispersion),
    cohortGap: cohortGap === null ? null : round3(cohortGap),
    engagement: engagement === null ? null : round3(engagement),
    // Nothing measurable at all scores a neutral 0.5, not 0: an unparseable
    // results page is our failure and must not teach the learner anything.
    yield: weight > 0 ? round3(weighted / weight) : 0.5,
    termsPresent: terms,
    entrants: parsed.entrants,
    completes: parsed.completes,
    screenedOut: parsed.screenedOut,
    questionsUsed: substantive.length,
  };
}
