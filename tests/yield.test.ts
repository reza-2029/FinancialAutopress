import { describe, expect, it } from "vitest";
import { parseResults } from "../lib/learning/parse-results";
import {
  cohortGapOf,
  dispersionOf,
  engagementOf,
  storyYield,
} from "../lib/learning/yield";

/**
 * The real reply from the rate-cut run, trimmed. Using the genuine format is
 * the point: a parser tested only against text I invented would pass and then
 * fail on the first live survey.
 */
const REAL_RESULTS = `**50 total entries — 47 completes, 3 disqualified at the screener** (94% completion rate). Median time: ~1 min 35 sec.

---

### S1 — Screener: Invested in financial markets in past 12 months?
*(base: 50 entrants; 3 disqualified on "No")*

| Answer | n | % |
|--------|---|---|
| Yes | 47 | 100% |
| No | 3 | — *(disqualified)* |

---

### Q1 — View of the Fed's rate cut decision
*(base: 47)*

| Answer | n | % |
|--------|---|---|
| Somewhat approve — a reasonable step | 19 | 40.4% |
| Somewhat disapprove — it's moving too fast | 11 | 23.4% |
| Neutral — no strong view | 8 | 17.0% |
| Strongly approve — the Fed is right to keep cutting | 7 | 14.9% |
| Strongly disapprove — rates should not have been cut | 2 | 4.3% |

---

### Q2 — Age bracket
*(base: 47)*

| Answer | n | % |
|--------|---|---|
| 18-34 | 16 | 34.0% |
| 35-54 | 18 | 38.3% |
| 55+ | 13 | 27.7% |
`;

describe("parseResults", () => {
  it("reads the totals line", () => {
    const p = parseResults(REAL_RESULTS);
    expect(p.entrants).toBe(50);
    expect(p.completes).toBe(47);
    expect(p.screenedOut).toBe(3);
  });

  it("marks the screener and excludes disqualified rows from its base", () => {
    const screener = parseResults(REAL_RESULTS).questions.find((q) => q.id === "S1");
    expect(screener?.isScreener).toBe(true);
    expect(screener?.base).toBe(47);
  });

  it("classifies an age question as a cohort axis, not an opinion", () => {
    const qs = parseResults(REAL_RESULTS).questions;
    expect(qs.find((q) => q.id === "Q1")?.isDemographic).toBe(false);
    expect(qs.find((q) => q.id === "Q2")?.isDemographic).toBe(true);
  });

  it("reads every answer count for an opinion question", () => {
    const q1 = parseResults(REAL_RESULTS).questions.find((q) => q.id === "Q1");
    expect(q1?.options.map((o) => o.n)).toEqual([19, 11, 8, 7, 2]);
    expect(q1?.base).toBe(47);
  });

  it("returns nothing rather than throwing on text it cannot read", () => {
    expect(parseResults("No responses have been collected yet.").questions).toEqual([]);
    expect(parseResults("").questions).toEqual([]);
  });
});

describe("dispersionOf", () => {
  it("scores a unanimous answer as no story at all", () => {
    expect(dispersionOf([47, 0, 0])).toBe(0);
  });

  it("scores an even split as maximal", () => {
    expect(dispersionOf([25, 25])).toBe(1);
    expect(dispersionOf([10, 10, 10, 10])).toBe(1);
  });

  it("is comparable across questions with different option counts", () => {
    // A 90/10 split should read about the same whether the question had two
    // options or five, or the median across a survey is meaningless.
    const two = dispersionOf([90, 10])!;
    const five = dispersionOf([90, 10, 0, 0, 0])!;
    expect(Math.abs(two - five)).toBeLessThan(0.2);
  });

  it("returns null when there is nothing to disagree about", () => {
    expect(dispersionOf([])).toBeNull();
    expect(dispersionOf([47])).toBeNull();
  });

  it("reads unanimity as zero regardless of how many options were offered", () => {
    // The property that made mode share the right choice over entropy.
    expect(dispersionOf([47, 0])).toBe(0);
    expect(dispersionOf([47, 0, 0, 0, 0])).toBe(0);
  });
});

describe("cohortGapOf", () => {
  const crosstab = (cells: Record<string, Record<string, number>>) => ({
    dimension: "Age",
    cells: new Map(
      Object.entries(cells).map(([cohort, byOption]) => [
        cohort,
        new Map(Object.entries(byOption)),
      ]),
    ),
  });

  it("measures the widest share difference on any one answer", () => {
    // Under-35s: 12/20 = 60% buy the dip. Over-55s: 4/20 = 20%.
    const gap = cohortGapOf(
      crosstab({
        "18-34": { "Buy the dip": 12, "Sit tight": 8 },
        "55+": { "Buy the dip": 4, "Sit tight": 16 },
      }),
    );
    expect(gap).toBeCloseTo(0.4, 5);
  });

  it("scores cohorts that answered identically as no story", () => {
    const gap = cohortGapOf(
      crosstab({
        "18-34": { Yes: 10, No: 10 },
        "55+": { Yes: 15, No: 15 },
      }),
    );
    expect(gap).toBe(0);
  });

  it("refuses to score a cohort too thin to claim anything from", () => {
    // The 55+ cell holds 3 people. A 100-point "gap" off three respondents is
    // exactly the false finding this guard exists to prevent.
    const gap = cohortGapOf(
      crosstab({
        "18-34": { Yes: 20, No: 20 },
        "55+": { Yes: 3, No: 0 },
      }),
    );
    expect(gap).toBeNull();
  });

  it("treats an unpicked option as 0%, not as missing data", () => {
    const gap = cohortGapOf(
      crosstab({
        "18-34": { Yes: 10, No: 10 },
        "55+": { No: 20 },
      }),
    );
    expect(gap).toBeCloseTo(0.5, 5);
  });
});

describe("engagementOf", () => {
  it("separates boredom from ineligibility", () => {
    // 50 entrants, 3 screened out, 47 of the 47 eligible finished.
    const good = engagementOf(50, 47, 3)!;
    // Same completion among the eligible, but half were the wrong audience.
    const mistargeted = engagementOf(50, 25, 25)!;
    expect(good).toBeGreaterThan(mistargeted);
    expect(good).toBeCloseTo(0.94, 2);
  });

  it("returns null with no entrants rather than a misleading zero", () => {
    expect(engagementOf(null, null, null)).toBeNull();
    expect(engagementOf(0, 0, 0)).toBeNull();
  });
});

describe("storyYield", () => {
  it("grades the real rate-cut survey, without a cohort gap", () => {
    const y = storyYield(parseResults(REAL_RESULTS));
    // No crosstab was requested, so the term is absent — not zero.
    expect(y.cohortGap).toBeNull();
    expect(y.termsPresent).toEqual(["dispersion", "engagement"]);
    expect(y.dispersion).toBeGreaterThan(0);
    expect(y.questionsUsed).toBe(1); // Q1 only; S1 and the age question excluded
  });

  it("renormalises rather than punishing a missing term", () => {
    const y = storyYield(parseResults(REAL_RESULTS));
    // With cohortGap absent, dispersion (0.3) and engagement (0.2) must still
    // span the full 0..1 range. Scoring the missing term as 0 would cap the
    // yield at 0.5 and teach the learner that every un-crosstabbed event
    // was mediocre.
    expect(y.yield).toBeGreaterThan(0.5);
  });

  it("gives an unreadable results page a neutral grade, not a bad one", () => {
    const y = storyYield(parseResults("the survey platform returned prose"));
    expect(y.yield).toBe(0.5);
    expect(y.termsPresent).toEqual([]);
  });

  it("ignores demographic questions when measuring dispersion", () => {
    // A panel spread evenly across age brackets has maximal "dispersion" on
    // age, which says nothing about whether the event produced disagreement.
    const onlyDemographics = `### Q1 — Age bracket

| Answer | n | % |
|--------|---|---|
| 18-34 | 20 | 50% |
| 55+ | 20 | 50% |
`;
    const y = storyYield(parseResults(onlyDemographics));
    expect(y.dispersion).toBeNull();
    expect(y.questionsUsed).toBe(0);
  });
});
