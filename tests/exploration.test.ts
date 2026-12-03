import { describe, expect, it } from "vitest";
import { defaultConfig } from "../lib/triggers/config";
import { suppress } from "../lib/triggers/suppress";
import { scoreEvent } from "../lib/triggers/score";
import { hist, obs, watch } from "./factories";

const NOW = new Date("2026-12-03T16:00:00Z"); // a Thursday, inside market hours
const cfg = {
  ...defaultConfig,
  scoreThreshold: 65,
  explorationFloor: 50,
  explorationRate: 0.08,
  explorationPerWeek: 1,
  learningEnabled: true,
};

const w = watch({ sigma20dPct: 2.0, tier: 1 });

/** A move that scores inside the 50-65 exploration band. */
function subThreshold() {
  const o = obs({ percentChange: -4.2 });
  const h = hist({ consecutiveDaysMoving: 1, daysSinceLastSurvey: 2 });
  const s = scoreEvent(o, w, h);
  return { o, h, s };
}

describe("the exploration slot", () => {
  it("puts the test case inside the band, so the rest of this file means something", () => {
    const { s } = subThreshold();
    expect(s.score).toBeGreaterThanOrEqual(cfg.explorationFloor);
    expect(s.score).toBeLessThan(cfg.scoreThreshold);
  });

  it("suppresses a sub-threshold event when no roll is offered", () => {
    const { o, h, s } = subThreshold();
    // No explorationRoll: this is the backtest path, which must never invent
    // events that did not happen.
    const r = suppress(o, w, h, s, { now: NOW, config: cfg });
    expect(r.suppressed).toBe(true);
    expect(r.reason).toBe("below_threshold");
  });

  it("fires on a winning roll, and marks it as exploration", () => {
    const { o, h, s } = subThreshold();
    const r = suppress(o, w, h, s, { now: NOW, config: cfg, explorationRoll: 0.01 });
    expect(r.suppressed).toBe(false);
    expect(r.isExploration).toBe(true);
  });

  it("suppresses on a losing roll", () => {
    const { o, h, s } = subThreshold();
    const r = suppress(o, w, h, s, { now: NOW, config: cfg, explorationRoll: 0.9 });
    expect(r.suppressed).toBe(true);
    expect(r.reason).toBe("below_threshold");
  });

  it("stops once the weekly budget is spent — the spend guard", () => {
    const { o, s } = subThreshold();
    const spent = hist({
      consecutiveDaysMoving: 1,
      daysSinceLastSurvey: 2,
      exploredThisWeek: 1,
    });
    const r = suppress(o, w, spent, s, { now: NOW, config: cfg, explorationRoll: 0.0 });
    expect(r.suppressed).toBe(true);
    expect(r.reason).toBe("below_threshold");
  });

  it("will not explore below the floor, however lucky the roll", () => {
    const o = obs({ percentChange: -2.1 }); // clears min_move, scores low
    const h = hist({ consecutiveDaysMoving: 4 });
    const s = scoreEvent(o, w, h);
    expect(s.score).toBeLessThan(cfg.explorationFloor);
    const r = suppress(o, w, h, s, { now: NOW, config: cfg, explorationRoll: 0.0 });
    expect(r.suppressed).toBe(true);
  });

  it("is switched off entirely with learningEnabled false", () => {
    const { o, h, s } = subThreshold();
    const r = suppress(o, w, h, s, {
      now: NOW,
      config: { ...cfg, learningEnabled: false },
      explorationRoll: 0.0,
    });
    expect(r.suppressed).toBe(true);
  });

  it("does not let exploration bypass the money guards", () => {
    const { o, s } = subThreshold();
    const capped = hist({
      consecutiveDaysMoving: 1,
      daysSinceLastSurvey: 2,
      firedToday: cfg.dailyCap,
    });
    const r = suppress(o, w, capped, s, { now: NOW, config: cfg, explorationRoll: 0.0 });
    expect(r.suppressed).toBe(true);
    expect(r.reason).toBe("daily_cap");
  });

  it("does not let exploration bypass the per-symbol cooldown", () => {
    const { o, s } = subThreshold();
    const recent = hist({
      consecutiveDaysMoving: 1,
      daysSinceLastSurvey: 2,
      lastEventAtForSymbol: new Date(NOW.getTime() - 2 * 3_600_000),
    });
    const r = suppress(o, w, recent, s, { now: NOW, config: cfg, explorationRoll: 0.0 });
    expect(r.suppressed).toBe(true);
    expect(r.reason).toBe("cooldown");
  });

  it("marks a normally-fired event as not exploration", () => {
    const o = obs({ percentChange: -9 });
    const h = hist();
    const s = scoreEvent(o, w, h);
    expect(s.score).toBeGreaterThanOrEqual(cfg.scoreThreshold);
    const r = suppress(o, w, h, s, { now: NOW, config: cfg, explorationRoll: 0.0 });
    expect(r.suppressed).toBe(false);
    expect(r.isExploration).toBe(false);
  });
});
