/**
 * Every tunable in one place, all overridable by env so you can tighten the
 * caps to 1 before a demo without touching code.
 */
function num(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export interface TriggerConfig {
  /** Fire at or above this score. Tune with `npm run backtest`. */
  scoreThreshold: number;
  /** Minimum absolute daily move, by asset class, in percent. */
  minMovePctEquity: number;
  minMovePctIndex: number;
  /** Prediction markets: percentage points. Kept low — log-odds does the work. */
  minMovePctPrediction: number;
  /** Hours before the same symbol may fire again. */
  cooldownHoursSymbol: number;
  /** Hours before the same asset class may fire again (index/commodity/macro). */
  cooldownHoursClass: number;
  /** Hours before the same sector may fire again. */
  cooldownHoursSector: number;
  /** Hard ceiling on fired events per calendar day (ET). */
  dailyCap: number;
  /** Max events in flight (claimed/surveying, not yet published). */
  concurrencyCap: number;
  /** Tier 3 names never fire on their own. */
  minTier: number;
}

export function loadConfig(): TriggerConfig {
  return {
    scoreThreshold: num("TRIGGER_SCORE_THRESHOLD", 55),
    minMovePctEquity: num("TRIGGER_MIN_MOVE_EQUITY", 2.0),
    minMovePctIndex: num("TRIGGER_MIN_MOVE_INDEX", 1.0),
    minMovePctPrediction: num("TRIGGER_MIN_MOVE_PREDICTION", 1.0),
    cooldownHoursSymbol: num("TRIGGER_COOLDOWN_HOURS_SYMBOL", 48),
    cooldownHoursClass: num("TRIGGER_COOLDOWN_HOURS_CLASS", 24),
    cooldownHoursSector: num("TRIGGER_COOLDOWN_HOURS_SECTOR", 24),
    dailyCap: num("TRIGGER_DAILY_CAP", 3),
    concurrencyCap: num("TRIGGER_CONCURRENCY_CAP", 1),
    minTier: num("TRIGGER_MIN_TIER", 2),
  };
}

export const defaultConfig: TriggerConfig = loadConfig();
