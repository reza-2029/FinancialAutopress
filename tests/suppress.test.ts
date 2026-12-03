import { describe, expect, it } from "vitest";
import { loadConfig } from "../lib/triggers/config";
import { NEAR_MISS_BAND, shouldRecordCandidate } from "../lib/triggers/emit";
import { isMarketHours } from "../lib/triggers/market-hours";
import { scoreEvent } from "../lib/triggers/score";
import { suppress } from "../lib/triggers/suppress";
import { hist, obs, watch } from "./factories";

const cfg = loadConfig();
// 01:00 ET — outside market hours on any day of the week.
const CLOSED = new Date("2026-12-02T06:00:00Z");

/** Run the real chain with only the market-hours gate bypassed. */
function run(o = obs(), w = watch(), h = hist(), now = CLOSED) {
  return suppress(o, w, h, scoreEvent(o, w, h), {
    now,
    bypassMarketHours: true,
    config: cfg,
  });
}

describe("market hours", () => {
  it("treats 01:00 ET as closed", () => {
    expect(isMarketHours(CLOSED)).toBe(false);
  });

  it("gates a real event outside market hours", () => {
    const o = obs(), w = watch(), h = hist();
    const r = suppress(o, w, h, scoreEvent(o, w, h), { now: CLOSED, config: cfg });
    expect(r).toEqual({ suppressed: true, reason: "market_hours" });
  });

  it("lets a bypassed event through so demos work at any hour", () => {
    expect(run().suppressed).toBe(false);
  });
});

describe("suppression chain", () => {
  it("passes a clean high-scoring event", () => {
    expect(run()).toEqual({ suppressed: false, isExploration: false });
  });

  it("floors trivial moves even when sigma is tiny", () => {
    const w = watch({ sigma20dPct: 0.2 });
    const o = obs({ percentChange: -1.5 });
    expect(run(o, w).reason).toBe("min_move");
  });

  it("never fires a tier-3 name alone", () => {
    expect(run(obs(), watch({ tier: 3 })).reason).toBe("tier_floor");
  });

  it("rejects a move that is real but not newsworthy", () => {
    const w = watch({ tier: 2, sigma20dPct: 2.0 });
    const o = obs({ percentChange: -4.0 });
    const h = hist({ consecutiveDaysMoving: 2 }); // scores 43, under the cut
    expect(run(o, w, h).reason).toBe("below_threshold");
  });

  it("blocks a second story on the same symbol inside the cooldown", () => {
    const recent = new Date(CLOSED.getTime() - 2 * 3_600_000);
    expect(run(obs(), watch(), hist({ lastEventAtForSymbol: recent })).reason).toBe("cooldown");
  });

  it("allows the same symbol again once the cooldown lapses", () => {
    const old = new Date(CLOSED.getTime() - 72 * 3_600_000);
    expect(run(obs(), watch(), hist({ lastEventAtForSymbol: old })).suppressed).toBe(false);
  });

  it("holds broad classes to one story at a time", () => {
    const recent = new Date(CLOSED.getTime() - 2 * 3_600_000);
    const w = watch({ symbol: "SPY", assetClass: "index", sector: null, sigma20dPct: 1.0 });
    const o = obs({ symbol: "SPY", percentChange: -3.0 });
    expect(run(o, w, hist({ lastEventAtForClass: recent })).reason).toBe("class_cooldown");
  });

  it("does not apply the class cooldown to single stocks", () => {
    const recent = new Date(CLOSED.getTime() - 2 * 3_600_000);
    expect(run(obs(), watch(), hist({ lastEventAtForClass: recent })).suppressed).toBe(false);
  });

  it("treats a correlated sector move as one story", () => {
    const recent = new Date(CLOSED.getTime() - 3 * 3_600_000);
    expect(run(obs(), watch(), hist({ lastEventAtForSector: recent })).reason).toBe("sector_dedup");
  });

  it("enforces the daily cap", () => {
    expect(run(obs(), watch(), hist({ firedToday: cfg.dailyCap })).reason).toBe("daily_cap");
  });

  it("enforces the concurrency cap", () => {
    const h = hist({ unpublishedCount: cfg.concurrencyCap });
    expect(run(obs(), watch(), h).reason).toBe("concurrency");
  });

  it("reports the most structural reason first", () => {
    // Trivial move AND over the daily cap: min_move is the useful answer.
    const h = hist({ firedToday: 99 });
    expect(run(obs({ percentChange: -0.1 }), watch(), h).reason).toBe("min_move");
  });
});

describe("candidate recording gate", () => {
  const T = 65;

  it("always keeps an event that fired", () => {
    expect(shouldRecordCandidate(70, T, undefined, true)).toBe(true);
  });

  it("keeps anything a policy rule held back, however it scored", () => {
    for (const r of ["cooldown", "class_cooldown", "sector_dedup", "daily_cap", "concurrency"]) {
      expect(shouldRecordCandidate(66, T, r, false)).toBe(true);
    }
  });

  it("keeps near-misses for threshold tuning", () => {
    expect(shouldRecordCandidate(T - NEAR_MISS_BAND, T, "below_threshold", false)).toBe(true);
  });

  it("drops the sweep noise", () => {
    expect(shouldRecordCandidate(40, T, "min_move", false)).toBe(false);
    expect(shouldRecordCandidate(45, T, "tier_floor", false)).toBe(false);
    expect(shouldRecordCandidate(T - NEAR_MISS_BAND - 1, T, "below_threshold", false)).toBe(false);
  });

  it("drops structural rejections however well they scored", () => {
    // A high score behind min_move or market_hours says nothing useful.
    expect(shouldRecordCandidate(80, T, "min_move", false)).toBe(false);
    expect(shouldRecordCandidate(80, T, "market_hours", false)).toBe(false);
  });
});
