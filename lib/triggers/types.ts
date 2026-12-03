export type AssetClass =
  | "equity"
  | "index"
  | "volatility"
  | "commodity"
  | "prediction";

export type EventKind =
  | "single_stock_shock"
  | "index_move"
  | "volatility_spike"
  | "commodity_move"
  | "macro_release"
  | "probability_shift";

export interface WatchlistEntry {
  symbol: string;
  name: string;
  sector: string | null;
  assetClass: AssetClass;
  tier: number;
  /** Typical ABSOLUTE daily move, in percent. Must come from daily closes. */
  sigma20dPct: number;
}

export interface Observation {
  symbol: string;
  ts: Date;
  price: number;
  /** Percent change vs previous close — Finnhub's `dp`. Cumulative from the open. */
  percentChange: number;
  prevClose: number | null;
  source: string;
  /** Only used for commodities, where stories are often cumulative. */
  weeklyPercentChange?: number | null;
  /**
   * Prediction markets only: the previous probability (0-100) we last saw.
   * Polymarket reports no change of its own, so the move is diffed against our
   * own last observation. null on first sighting, which scores zero magnitude.
   */
  previousValue?: number | null;
}

export interface History {
  /**
   * Prior consecutive sessions this symbol has already been moving in the same
   * direction. 0 on the first day, so novelty pays out in full.
   */
  consecutiveDaysMoving: number;
  /** Days since we last surveyed this symbol. null = never surveyed. */
  daysSinceLastSurvey: number | null;
  lastEventAtForSymbol: Date | null;
  lastEventAtForClass: Date | null;
  lastEventAtForSector: Date | null;
  /** Events fired today, across all symbols. */
  firedToday: number;
  /** Events claimed/surveying but not yet published. */
  unpublishedCount: number;
}

export interface ScoreComponents {
  magnitude: number;
  salience: number;
  novelty: number;
  opinionGap: number;
  direction: number;
}

export interface Scored {
  score: number;
  components: ScoreComponents;
  sigma: number;
  kind: EventKind;
}

export type SuppressionReason =
  | "market_hours"
  | "min_move"
  | "tier_floor"
  | "below_threshold"
  | "cooldown"
  | "class_cooldown"
  | "sector_dedup"
  | "daily_cap"
  | "concurrency";

export interface SuppressionResult {
  suppressed: boolean;
  reason?: SuppressionReason;
}
