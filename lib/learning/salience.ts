/**
 * Turns story yield into a corrected `salience` term for the scorer.
 *
 * `salience` is currently a hand-set constant — 25 for a tier-1 name, 15 for
 * tier 2. That is a reasonable prior and a poor long-run answer: whether NVDA
 * reliably produces disagreement is an empirical question, and after fifteen
 * surveys we have evidence.
 *
 * Three deliberate choices, each guarding against a way this fails:
 *
 * 1. SHRINKAGE, NOT FITTING. At 2-5 events a week a regression has tens of
 *    observations and would mostly fit noise. So an estimate is pulled toward
 *    its parent — symbol toward sector, sector toward asset class, asset class
 *    toward the global mean — and a symbol with two surveys keeps its tier
 *    prior almost untouched. Evidence has to accumulate to move anything.
 *
 * 2. RECENCY WEIGHTS. A topic that split the market in March may be settled by
 *    June. Observations decay with a half-life, so the estimate tracks the
 *    current regime instead of averaging over all history.
 *
 * 3. A DRIFT CAP. Learned salience can move a symbol by at most ±driftCap
 *    points from its tier prior. Without it the loop eats itself: raising
 *    NVDA's salience makes NVDA fire more often, which produces more NVDA
 *    observations, which raises it further. The cap keeps the hand-set tiers as
 *    the backbone and lets evidence adjust, not replace, them.
 */

export interface YieldObservation {
  symbol: string | null;
  sector: string | null;
  assetClass: string | null;
  /** 0..1, from storyYield(). */
  yield: number;
  at: Date;
  /** Fired below the cut, so an unbiased sample. Weighted up — see below. */
  isExploration: boolean;
}

export interface LearnerConfig {
  /** Days for an observation's weight to halve. */
  halfLifeDays: number;
  /**
   * Prior strength, in effective observations. A level needs about this much
   * evidence before it moves halfway from its parent toward its own mean, so
   * it sets how slowly the system is willing to change its mind. At 2-5 events
   * a week, 8 means roughly two months of evidence on one symbol before its
   * salience is half its own and half inherited.
   */
  priorStrength: number;
  /** Maximum points learned salience may move a symbol from its tier prior. */
  driftCap: number;
  /**
   * The yield deviation that earns the full drift. 0.2 means a topic yielding
   * 0.2 above the global average gets the whole +driftCap.
   */
  deviationScale: number;
  /**
   * Exploration events are the only unbiased observations we have — everything
   * else was chosen by the very threshold we are trying to correct. Counting
   * them for more than one observation is how the learner escapes its own
   * selection bias.
   */
  explorationWeight: number;
}

export const defaultLearnerConfig: LearnerConfig = {
  halfLifeDays: 45,
  priorStrength: 8,
  driftCap: 10,
  deviationScale: 0.2,
  explorationWeight: 2.5,
};

interface Pool {
  weightedSum: number;
  weight: number;
}

const empty = (): Pool => ({ weightedSum: 0, weight: 0 });

function add(pool: Pool, value: number, weight: number): void {
  pool.weightedSum += value * weight;
  pool.weight += weight;
}

/**
 * Pool arithmetic is additive, which lets us build SIBLING-ONLY pools by
 * subtraction: the Technology evidence excluding NVDA, the equity evidence
 * excluding Technology, and so on.
 *
 * This matters more than it looks. If each level included its own children, a
 * single observation would enter at all four levels and compound through four
 * shrinkage steps — one good survey on NVDA moved it the full drift cap, which
 * is precisely what shrinkage is supposed to prevent. Each observation must
 * inform a level exactly once: its own, and only as a prior for the levels
 * below it.
 */
function without(parent: Pool | undefined, child: Pool | undefined): Pool {
  return {
    weightedSum: (parent?.weightedSum ?? 0) - (child?.weightedSum ?? 0),
    weight: Math.max(0, (parent?.weight ?? 0) - (child?.weight ?? 0)),
  };
}

/**
 * Pulls a level's own weighted mean toward its parent estimate in proportion to
 * how much evidence it has. With no evidence the answer IS the parent.
 */
function shrink(pool: Pool | undefined, parent: number, priorStrength: number): number {
  if (!pool || pool.weight <= 0) return parent;
  return (pool.weightedSum + priorStrength * parent) / (pool.weight + priorStrength);
}

export interface SalienceModel {
  /** The learned estimate for a symbol, 0..1, after shrinkage. */
  estimateFor(symbol: string | null, sector: string | null, assetClass: string | null): number;
  /** Points to add to the hand-set tier prior, within ±driftCap. */
  adjustmentFor(symbol: string | null, sector: string | null, assetClass: string | null): number;
  /** The global weighted mean yield, which adjustments are measured against. */
  readonly globalMean: number;
  /** Effective (recency-weighted) observation count behind the model. */
  readonly effectiveN: number;
  /** How many of those came from the exploration slot. */
  readonly explorationN: number;
}

/**
 * Builds the model from whatever yield history exists. With no history every
 * adjustment is 0, so the scorer behaves exactly as it does today — the
 * learning layer is inert until it has something to say.
 */
export function buildSalienceModel(
  observations: YieldObservation[],
  now: Date = new Date(),
  config: LearnerConfig = defaultLearnerConfig,
): SalienceModel {
  const global = empty();
  const byClass = new Map<string, Pool>();
  const bySector = new Map<string, Pool>();
  const bySymbol = new Map<string, Pool>();

  let explorationN = 0;

  const bump = (map: Map<string, Pool>, key: string | null, value: number, w: number) => {
    if (!key) return;
    let pool = map.get(key);
    if (!pool) {
      pool = empty();
      map.set(key, pool);
    }
    add(pool, value, w);
  };

  const halfLife = Math.max(1, config.halfLifeDays);

  for (const o of observations) {
    if (!Number.isFinite(o.yield)) continue;
    const ageDays = Math.max(0, (now.getTime() - o.at.getTime()) / 86_400_000);
    const recency = Math.pow(0.5, ageDays / halfLife);
    const w = recency * (o.isExploration ? config.explorationWeight : 1);
    if (w <= 0) continue;

    if (o.isExploration) explorationN += recency;

    add(global, o.yield, w);
    bump(byClass, o.assetClass, o.yield, w);
    bump(bySector, o.sector, o.yield, w);
    bump(bySymbol, o.symbol, o.yield, w);
  }

  // A neutral 0.5 anchors the top of the hierarchy, so a handful of early
  // observations cannot swing the global mean to an extreme.
  const globalMean = shrink(global, 0.5, config.priorStrength);

  function estimateFor(
    symbol: string | null,
    sector: string | null,
    assetClass: string | null,
  ): number {
    const k = config.priorStrength;
    const symbolPool = symbol ? bySymbol.get(symbol) : undefined;
    const sectorPool = sector ? bySector.get(sector) : undefined;
    const classPool = assetClass ? byClass.get(assetClass) : undefined;

    // Each level sees only its siblings' evidence, so the chain is a genuine
    // prior for the level below rather than an echo of it.
    const otherClasses = shrink(without(global, classPool), 0.5, k);
    const otherSectors = shrink(without(classPool, sectorPool), otherClasses, k);
    const otherSymbols = shrink(without(sectorPool, symbolPool), otherSectors, k);

    return shrink(symbolPool, otherSymbols, k);
  }

  function adjustmentFor(
    symbol: string | null,
    sector: string | null,
    assetClass: string | null,
  ): number {
    const est = estimateFor(symbol, sector, assetClass);
    const scale = config.deviationScale > 0 ? config.deviationScale : 1;
    const z = Math.max(-1, Math.min(1, (est - globalMean) / scale));
    return Math.round(config.driftCap * z * 10) / 10;
  }

  return {
    estimateFor,
    adjustmentFor,
    globalMean: Math.round(globalMean * 1000) / 1000,
    effectiveN: Math.round(global.weight * 100) / 100,
    explorationN: Math.round(explorationN * 100) / 100,
  };
}

/** A model that knows nothing and therefore changes nothing. */
export const inertSalienceModel: SalienceModel = buildSalienceModel([]);
