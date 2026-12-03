import { describe, expect, it } from "vitest";
import { logOddsShift, logit } from "../lib/triggers/odds";
import { scoreEvent } from "../lib/triggers/score";
import { tierForVolume } from "../lib/triggers/polymarket";
import { hist, obs, watch } from "./factories";

const market = (over = {}) =>
  watch({
    symbol: "PM:123",
    name: "Will the Fed cut rates in January?",
    sector: null,
    assetClass: "prediction",
    tier: 1,
    sigma20dPct: 1.0,
    ...over,
  });

const tick = (probability: number, previous: number | null) =>
  obs({
    symbol: "PM:123",
    price: probability,
    percentChange: previous === null ? 0 : probability - previous,
    prevClose: previous,
    previousValue: previous,
    source: "polymarket",
  });

describe("log-odds", () => {
  it("is zero at even money", () => {
    expect(logit(0.5)).toBe(0);
  });

  it("treats a tripling of odds as larger than a 4-point wobble", () => {
    const wobble = Math.abs(logOddsShift(54, 50)); // 4 points mid-range
    const tripling = Math.abs(logOddsShift(6, 2)); // 4 points near the edge
    expect(tripling).toBeGreaterThan(wobble * 5);
  });

  it("clamps the asymptotes so 0% and 100% stay finite", () => {
    expect(Number.isFinite(logit(0))).toBe(true);
    expect(Number.isFinite(logit(1))).toBe(true);
  });

  it("is symmetric", () => {
    expect(logOddsShift(70, 35)).toBeCloseTo(-logOddsShift(35, 70), 10);
  });
});

describe("prediction market scoring", () => {
  it("scores a large belief shift highly", () => {
    const s = scoreEvent(tick(70, 35), market(), hist());
    expect(s.kind).toBe("probability_shift");
    expect(s.components.magnitude).toBeGreaterThan(30);
  });

  it("ignores a small mid-range wobble", () => {
    expect(scoreEvent(tick(54, 50), market(), hist()).components.magnitude).toBe(0);
  });

  it("still rates a 4-point move near the edge as meaningful", () => {
    // 2% -> 6% is only 4 points but triples the implied odds.
    expect(scoreEvent(tick(6, 2), market(), hist()).components.magnitude).toBeGreaterThan(20);
  });

  it("scores zero magnitude on first sighting, with no baseline", () => {
    expect(scoreEvent(tick(70, null), market(), hist()).components.magnitude).toBe(0);
  });

  it("gives no direction bonus — neither way is inherently the story", () => {
    expect(scoreEvent(tick(70, 35), market(), hist()).components.direction).toBe(0);
    expect(scoreEvent(tick(35, 70), market(), hist()).components.direction).toBe(0);
  });

  it("uses volume as salience, since a thin market is not a crowd", () => {
    expect(tierForVolume(19_000_000)).toBe(1);
    expect(tierForVolume(2_000_000)).toBe(2);
    expect(tierForVolume(5_000)).toBe(3);
  });

  it("ignores sigma entirely — log-odds is already scale-free", () => {
    const a = scoreEvent(tick(70, 35), market({ sigma20dPct: 1.0 }), hist());
    const b = scoreEvent(tick(70, 35), market({ sigma20dPct: 9.0 }), hist());
    expect(a.score).toBe(b.score);
  });
});
