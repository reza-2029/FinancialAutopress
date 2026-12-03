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

function flag(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  return !["0", "false", "no", "off"].includes(raw.trim().toLowerCase());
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

  /**
   * Below this score nothing fires, ever. Between it and `scoreThreshold` sits
   * the exploration band: the only place the learner can get observations its
   * own threshold did not already approve.
   */
  explorationFloor: number;
  /** Probability an eligible sub-threshold candidate is explored. */
  explorationRate: number;
  /** Hard ceiling on exploration events per rolling 7 days. The spend guard. */
  explorationPerWeek: number;
  /** Set false to freeze the learner and score exactly as the hand-set tiers do. */
  learningEnabled: boolean;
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
    explorationFloor: num("TRIGGER_EXPLORATION_FLOOR", 50),
    explorationRate: num("TRIGGER_EXPLORATION_RATE", 0.08),
    explorationPerWeek: num("TRIGGER_EXPLORATION_PER_WEEK", 1),
    learningEnabled: flag("TRIGGER_LEARNING_ENABLED", true),
  };
}

export const defaultConfig: TriggerConfig = loadConfig();
