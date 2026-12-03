import { describe, expect, it } from "vitest";
import {
  buildSalienceModel,
  defaultLearnerConfig,
  type YieldObservation,
} from "../lib/learning/salience";
import { scoreEvent } from "../lib/triggers/score";
import { hist, obs, watch } from "./factories";

const NOW = new Date("2026-12-03T16:00:00Z");

function ob(over: Partial<YieldObservation> = {}): YieldObservation {
  return {
    symbol: "NVDA",
    sector: "Technology",
    assetClass: "equity",
    yield: 0.8,
    at: NOW,
    isExploration: false,
    ...over,
  };
}

/**
 * A background of ordinary surveys on other sectors. The adjustment is
 * comparative by construction: with NVDA as the ONLY history, "NVDA yields 0.9"
 * and "the average event yields 0.9" are the same statement, and the correct
 * adjustment is zero. Every test that expects movement has to say what the
 * movement is relative to.
 */
function background(n = 20, y = 0.45): YieldObservation[] {
  return Array.from({ length: n }, (_, i) =>
    ob({ symbol: `BG${i}`, sector: `Sector${i % 4}`, yield: y }),
  );
}

describe("buildSalienceModel", () => {
  it("changes nothing when it has learned nothing", () => {
    const model = buildSalienceModel([], NOW);
    expect(model.adjustmentFor("NVDA", "Technology", "equity")).toBe(0);
    expect(model.globalMean).toBe(0.5);
  });

  it("says nothing when a symbol is the only thing it has ever seen", () => {
    // Not a degenerate case — it is the honest answer. If every survey we ever
    // ran was about NVDA, we have no evidence NVDA is better than average,
    // because NVDA *is* the average.
    const only = Array.from({ length: 15 }, () => ob({ yield: 0.9 }));
    expect(buildSalienceModel(only, NOW).adjustmentFor("NVDA", "Technology", "equity")).toBe(0);
  });

  it("barely moves a symbol on one observation", () => {
    // Shrinkage is the whole guard against fitting noise: one great survey must
    // not promote a ticker.
    const model = buildSalienceModel([...background(), ob({ yield: 1.0 })], NOW);
    expect(model.adjustmentFor("NVDA", "Technology", "equity")).toBeLessThan(3);
  });

  it("moves a symbol once the evidence accumulates", () => {
    const many = Array.from({ length: 15 }, () => ob({ yield: 0.9 }));
    const model = buildSalienceModel([...background(), ...many], NOW);
    const adj = model.adjustmentFor("NVDA", "Technology", "equity");
    expect(adj).toBeGreaterThan(4);
    expect(adj).toBeLessThanOrEqual(defaultLearnerConfig.driftCap);
  });

  it("penalises a topic that reliably produces unanimity", () => {
    const dull = Array.from({ length: 15 }, () =>
      ob({ symbol: "KO", sector: "Staples", yield: 0.05 }),
    );
    const model = buildSalienceModel([...background(), ...dull], NOW);
    expect(model.adjustmentFor("KO", "Staples", "equity")).toBeLessThan(-4);
  });

  it("never drifts further than the cap, however lopsided the history", () => {
    const extreme = Array.from({ length: 500 }, () => ob({ yield: 1.0 }));
    const model = buildSalienceModel([...background(), ...extreme], NOW);
    // The runaway-feedback guard: more NVDA data must not keep raising NVDA
    // without bound, or the system ends up surveying one ticker forever.
    expect(model.adjustmentFor("NVDA", "Technology", "equity")).toBeLessThanOrEqual(
      defaultLearnerConfig.driftCap,
    );
  });

  it("lets a sector inform a symbol it has never seen", () => {
    // Twelve good Technology surveys, none on AMD. AMD should still inherit
    // some of it — that is what the hierarchy is for.
    const sectorHistory = Array.from({ length: 12 }, (_, i) =>
      ob({ symbol: `TECH${i}`, sector: "Technology", yield: 0.9 }),
    );
    const model = buildSalienceModel([...background(), ...sectorHistory], NOW);
    expect(model.adjustmentFor("AMD", "Technology", "equity")).toBeGreaterThan(1);
  });

  it("forgets a stale regime", () => {
    const many = (at: Date) => Array.from({ length: 15 }, () => ob({ yield: 1.0, at }));
    const stale = buildSalienceModel(
      [...background(), ...many(new Date("2026-01-01T00:00:00Z"))],
      NOW,
    );
    const fresh = buildSalienceModel([...background(), ...many(NOW)], NOW);
    expect(stale.adjustmentFor("NVDA", "Technology", "equity")).toBeLessThan(
      fresh.adjustmentFor("NVDA", "Technology", "equity"),
    );
  });

  it("weights an exploration observation above a threshold-approved one", () => {
    const biased = buildSalienceModel([...background(), ob({ yield: 0.9 })], NOW);
    const unbiased = buildSalienceModel(
      [...background(), ob({ yield: 0.9, isExploration: true })],
      NOW,
    );
    expect(unbiased.adjustmentFor("NVDA", "Technology", "equity")).toBeGreaterThan(
      biased.adjustmentFor("NVDA", "Technology", "equity"),
    );
    expect(unbiased.explorationN).toBeCloseTo(1, 2);
  });
});

describe("scoreEvent with a learner", () => {
  const w = watch({ symbol: "NVDA", sector: "Technology", tier: 1, sigma20dPct: 2.0 });

  it("scores exactly as before when no model is passed", () => {
    const s = scoreEvent(obs({ percentChange: -6 }), w, hist());
    expect(s.components.salience).toBe(25);
    expect(s.components.salienceAdjustment).toBe(0);
  });

  it("records the correction separately from the prior", () => {
    const model = buildSalienceModel(
      [
        ...Array.from({ length: 20 }, (_, i) =>
          ob({ symbol: `BG${i}`, sector: `Sector${i % 4}`, yield: 0.45 }),
        ),
        ...Array.from({ length: 15 }, () => ob({ yield: 0.9 })),
      ],
      NOW,
    );
    const s = scoreEvent(obs({ percentChange: -6 }), w, hist(), { model });
    expect(s.components.salienceAdjustment).toBeGreaterThan(0);
    // The prior stays reconstructible: salience minus its adjustment is 25.
    expect(s.components.salience - s.components.salienceAdjustment).toBeCloseTo(25, 1);
  });

  it("never drives salience negative", () => {
    const tier3 = watch({ symbol: "XYZ", sector: "Utilities", tier: 3, sigma20dPct: 2.0 });
    const model = buildSalienceModel(
      [
        ...Array.from({ length: 20 }, (_, i) =>
          ob({ symbol: `BG${i}`, sector: `Sector${i % 4}`, yield: 0.6 }),
        ),
        ...Array.from({ length: 50 }, () => ob({ symbol: "XYZ", sector: "Utilities", yield: 0 })),
      ],
      NOW,
    );
    const s = scoreEvent(obs({ symbol: "XYZ", percentChange: -6 }), tier3, hist(), { model });
    expect(s.components.salience).toBeGreaterThanOrEqual(0);
  });
});
