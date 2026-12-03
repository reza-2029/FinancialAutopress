import { describe, expect, it } from "vitest";
import {
  AGE_COHORTS,
  CHURN_REASONS,
  INCOME_COHORTS,
  PANEL,
  PRICE_POINTS,
  REGION_COHORTS,
  bestPriceFor,
  blendedRevenueAt,
  rankedSegments,
  revenuePerThousand,
  singlePriceVsTiered,
} from "../lib/analytics/audience";

/**
 * The data is invented, so these tests are not checking that it is true. They
 * check it is COHERENT — that the cohorts add up, the ladders fall the way a
 * demand curve has to, and every figure on the page can be rederived from the
 * rates beneath it. A demo whose numbers contradict each other is worse than
 * no demo, and a judge reading carefully is exactly who would notice.
 */
describe("the panel adds up", () => {
  it("splits into the stated total three different ways", () => {
    for (const cut of [AGE_COHORTS, REGION_COHORTS, INCOME_COHORTS]) {
      expect(cut.reduce((s, c) => s + c.n, 0)).toBe(PANEL.total);
    }
  });

  it("accounts for every respondent's provenance", () => {
    expect(PANEL.fromFlashpointPanel + PANEL.modelled).toBe(PANEL.total);
  });
});

describe("the price ladders behave like demand curves", () => {
  const everyCohort = [...AGE_COHORTS, ...REGION_COHORTS, ...INCOME_COHORTS];

  it("never has more people buying as the price rises", () => {
    for (const c of everyCohort) {
      for (let i = 1; i < c.ladder.length; i += 1) {
        expect(c.ladder[i]).toBeLessThanOrEqual(c.ladder[i - 1]);
      }
    }
  });

  it("gives every cohort one rate per tested price", () => {
    for (const c of everyCohort) expect(c.ladder).toHaveLength(PRICE_POINTS.length);
  });

  it("keeps every rate a share of the cohort", () => {
    for (const c of everyCohort) {
      for (const v of c.ladder) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(100);
      }
    }
  });
});

describe("the pricing finding", () => {
  it("puts the best price lower for Gen Z than for the over-60s", () => {
    // This is the claim the page is built on, so it is worth pinning: if an
    // edit to the ladders ever flattens it, the recommendation goes with it.
    const genZ = bestPriceFor(AGE_COHORTS[0]);
    const over60 = bestPriceFor(AGE_COHORTS[3]);
    expect(genZ.price).toBeLessThan(over60.price);
  });

  it("has Gen Z convert best at $5 yet be worth least", () => {
    const genZ = AGE_COHORTS[0];
    const over60 = AGE_COHORTS[3];
    expect(genZ.ladder[0]).toBeGreaterThan(over60.ladder[0]);
    expect(bestPriceFor(genZ).revenuePerThousand).toBeLessThan(
      bestPriceFor(over60).revenuePerThousand,
    );
  });

  it("shows tiering beating the best single price", () => {
    const r = singlePriceVsTiered();
    expect(r.tieredRevenuePerThousand).toBeGreaterThan(r.singleRevenuePerThousand);
    expect(r.upliftPct).toBeGreaterThan(0);
    expect(PRICE_POINTS).toContain(r.bestSinglePrice as 5);
  });

  it("derives revenue from the rate rather than storing it", () => {
    expect(revenuePerThousand(22, 10)).toBe(2200);
    expect(blendedRevenueAt(10)).toBeGreaterThan(0);
  });
});

describe("the acquisition ranking", () => {
  const ranked = rankedSegments();

  it("sorts by what a thousand reached people are worth", () => {
    for (let i = 1; i < ranked.length; i += 1) {
      expect(ranked[i - 1].revenuePerThousand).toBeGreaterThanOrEqual(
        ranked[i].revenuePerThousand,
      );
    }
  });

  it("keeps monthly revenue consistent with reach, rate and price", () => {
    for (const s of ranked) {
      expect(s.monthlyRevenue).toBe(Math.round((s.conversionPct / 100) * s.reachable * s.price));
      expect(s.retainedAnnualRevenue).toBeLessThan(s.monthlyRevenue * 12);
    }
  });

  it("does not rank the biggest or best-converting segment first", () => {
    // The point of the page: Gen Z converts most and is worth least per head,
    // so a ranking by conversion or by reach would send the money to the
    // wrong place.
    const best = ranked[0];
    const byConversion = [...ranked].sort((a, b) => b.conversionPct - a.conversionPct)[0];
    const byReach = [...ranked].sort((a, b) => b.reachable - a.reachable)[0];
    expect(best.label).not.toBe(byConversion.label);
    expect(best.label).not.toBe(byReach.label);
  });
});

describe("churn reasons", () => {
  it("accounts for everyone at risk", () => {
    expect(CHURN_REASONS.reduce((s, r) => s + r.pct, 0)).toBe(100);
  });
});
