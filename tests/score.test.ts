import { describe, expect, it } from "vitest";
import { scoreEvent } from "../lib/triggers/score";
import { hist, obs, watch } from "./factories";

describe("scoreEvent", () => {
  it("clears the default cut for a 3-sigma tier-1 drop", () => {
    const s = scoreEvent(obs(), watch(), hist());
    // magnitude 24 + salience 25 + novelty 20 + opinionGap 10 + direction 5
    expect(s.sigma).toBe(3);
    expect(s.score).toBe(84);
    expect(s.kind).toBe("single_stock_shock");
  });

  it("normalizes by volatility, not raw percent", () => {
    const quiet = scoreEvent(obs({ percentChange: -5 }), watch({ sigma20dPct: 1.0 }), hist());
    const jumpy = scoreEvent(obs({ percentChange: -5 }), watch({ sigma20dPct: 5.0 }), hist());
    // Same 5% move: an earthquake for a quiet name, a Tuesday for a jumpy one.
    expect(quiet.score).toBeGreaterThan(jumpy.score);
    expect(jumpy.components.magnitude).toBe(0);
  });

  it("decays with each additional day of the same move", () => {
    const day1 = scoreEvent(obs(), watch(), hist({ consecutiveDaysMoving: 0 }));
    const day2 = scoreEvent(obs(), watch(), hist({ consecutiveDaysMoving: 1 }));
    const day4 = scoreEvent(obs(), watch(), hist({ consecutiveDaysMoving: 3 }));
    expect(day1.score).toBeGreaterThan(day2.score);
    expect(day2.score).toBeGreaterThan(day4.score);
    expect(day1.components.novelty).toBe(20);
    expect(day4.components.novelty).toBe(2.5);
  });

  it("drops the score below the cut by day 3 for a marginal tier-2 move", () => {
    const w = watch({ symbol: "KO", tier: 2, sigma20dPct: 2.0 });
    const o = obs({ symbol: "KO", percentChange: -4.0 });
    expect(scoreEvent(o, w, hist({ consecutiveDaysMoving: 0 })).score).toBe(58);
    expect(scoreEvent(o, w, hist({ consecutiveDaysMoving: 2 })).score).toBe(43);
  });

  it("ranks a tier-1 name above a tier-2 name on an identical move", () => {
    const o = obs({ percentChange: -6 });
    const t1 = scoreEvent(o, watch({ tier: 1 }), hist());
    const t2 = scoreEvent(o, watch({ tier: 2 }), hist());
    expect(t1.score - t2.score).toBe(10);
  });

  it("pays the opinion-gap term for a stale topic", () => {
    const fresh = scoreEvent(obs(), watch(), hist({ daysSinceLastSurvey: 0 }));
    const stale = scoreEvent(obs(), watch(), hist({ daysSinceLastSurvey: 14 }));
    expect(stale.score - fresh.score).toBe(10);
  });

  it("favours drops over rallies", () => {
    const drop = scoreEvent(obs({ percentChange: -6 }), watch(), hist());
    const rally = scoreEvent(obs({ percentChange: 6 }), watch(), hist());
    expect(drop.score - rally.score).toBe(5);
  });

  it("opens the gate earlier for an index than a single stock", () => {
    const o = obs({ symbol: "SPY", percentChange: -2.0 });
    const idx = scoreEvent(o, watch({ symbol: "SPY", assetClass: "index", sigma20dPct: 1.0 }), hist());
    const eq = scoreEvent(o, watch({ sigma20dPct: 1.0 }), hist());
    expect(idx.kind).toBe("index_move");
    expect(idx.components.magnitude).toBeGreaterThan(eq.components.magnitude);
  });

  it("scores volatility on raw percent, ignoring sigma", () => {
    const w = watch({ symbol: "VIXY", assetClass: "volatility", sigma20dPct: 5.0 });
    const a = scoreEvent(obs({ symbol: "VIXY", percentChange: 20 }), w, hist());
    const b = scoreEvent(obs({ symbol: "VIXY", percentChange: 20 }), { ...w, sigma20dPct: 1.0 }, hist());
    expect(a.kind).toBe("volatility_spike");
    expect(a.score).toBe(b.score); // sigma plays no part
  });

  it("lets a cumulative weekly move carry a commodity story", () => {
    const w = watch({ symbol: "USO", assetClass: "commodity", sector: "Energy", sigma20dPct: 2.0 });
    const flatDay = obs({ symbol: "USO", percentChange: -1.0, weeklyPercentChange: -14 });
    const s = scoreEvent(flatDay, w, hist());
    // The day alone is nothing; the week is the story.
    expect(s.components.magnitude).toBeGreaterThan(0);
  });

  it("never divides by a zero sigma", () => {
    const s = scoreEvent(obs(), watch({ sigma20dPct: 0 }), hist());
    expect(Number.isFinite(s.score)).toBe(true);
    expect(s.components.magnitude).toBe(0);
  });
});
