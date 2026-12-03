/**
 * Log-odds helpers. Pure, so the scorer can stay free of any module that does
 * network calls.
 *
 * Probabilities are bounded, which makes percentage points the wrong unit for
 * "how much did belief move": 50% -> 54% is trivial, while 2% -> 6% is a
 * tripling of implied odds and only 4 points. Log-odds treats both correctly
 * and is scale-free, so no volatility estimate is needed.
 */

/** log(p / (1-p)), clamped away from the asymptotes. Takes p as 0-1. */
export function logit(p: number): number {
  const x = Math.min(Math.max(p, 0.005), 0.995);
  return Math.log(x / (1 - x));
}

/** Signed log-odds shift between two probabilities given as 0-100. */
export function logOddsShift(nowPct: number, thenPct: number): number {
  return logit(nowPct / 100) - logit(thenPct / 100);
}
