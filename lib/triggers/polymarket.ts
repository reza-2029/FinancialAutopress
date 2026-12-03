/**
 * Polymarket as a trigger source. Free, keyless, no signup.
 *
 * Each market is a binary question whose price IS the crowd-implied
 * probability. A sharp move in that probability is a real event — "January cut
 * odds went 35% to 70% overnight" — and it is the only way we get a political
 * or macro signal as a NUMBER rather than as text needing interpretation.
 *
 * Two things make this different from a stock quote:
 *
 *   1. Polymarket gives only the CURRENT probability, never a change. So the
 *      move must be diffed against our own last stored observation.
 *   2. Probabilities are bounded, so percentage points are the wrong unit.
 *      50% -> 54% is trivial; 2% -> 6% is a TRIPLING of implied odds but only
 *      4 points. We score the log-odds (logit) shift, which treats both
 *      correctly and is scale-free, so no sigma is needed.
 */

import { logOddsShift } from "./odds";

export { logit, logOddsShift } from "./odds";

const GAMMA = "https://gamma-api.polymarket.com";

/** Only questions a finance reader would have an opinion about. */
const KEYWORDS = [
  "fed", "interest rate", "rate cut", "rate hike", "powell",
  "recession", "cpi", "inflation", "gdp", "unemployment", "jobs report",
  "shutdown", "tariff", "treasury", "oil price", "s&p", "nasdaq",
];

/** Below this, the price is noise rather than a crowd view. */
export const MIN_VOLUME_USD = 1_000_000;

export interface PredictionMarket {
  /** Stable id we use as the watchlist symbol, e.g. PM:512345. */
  symbol: string;
  id: string;
  question: string;
  /** Implied probability of YES, 0-100. */
  probability: number;
  volumeUsd: number;
}

interface GammaMarket {
  id?: string;
  question?: string;
  volumeNum?: number | string;
  volume?: number | string;
  outcomePrices?: string | string[];
  closed?: boolean;
}

function firstPrice(m: GammaMarket): number | null {
  let op = m.outcomePrices;
  if (typeof op === "string") {
    try {
      op = JSON.parse(op) as string[];
    } catch {
      return null;
    }
  }
  if (!Array.isArray(op) || op.length === 0) return null;
  const p = Number(op[0]);
  return Number.isFinite(p) ? p * 100 : null;
}

/**
 * Open, liquid, finance-relevant markets. Discovered each poll rather than
 * configured, because prediction markets are ephemeral — the December Fed
 * market resolves and vanishes, a January one appears. A hand-maintained list
 * would rot within a week.
 */
export async function fetchCuratedMarkets(
  limit = 200,
): Promise<{ markets: PredictionMarket[]; scanned: number; error?: string }> {
  let res: Response;
  try {
    res = await fetch(
      `${GAMMA}/markets?limit=${limit}&closed=false&order=volumeNum&ascending=false`,
      { cache: "no-store" },
    );
  } catch (err) {
    return { markets: [], scanned: 0, error: `network: ${String(err)}` };
  }

  if (!res.ok) return { markets: [], scanned: 0, error: `http_${res.status}` };

  let raw: GammaMarket[];
  try {
    raw = (await res.json()) as GammaMarket[];
  } catch (err) {
    return { markets: [], scanned: 0, error: `parse: ${String(err)}` };
  }
  if (!Array.isArray(raw)) return { markets: [], scanned: 0, error: "unexpected shape" };

  const markets: PredictionMarket[] = [];

  for (const m of raw) {
    if (m.closed) continue;
    const question = m.question ?? "";
    const haystack = question.toLowerCase();
    if (!KEYWORDS.some((k) => haystack.includes(k))) continue;

    const volumeUsd = Number(m.volumeNum ?? m.volume ?? 0);
    if (!Number.isFinite(volumeUsd) || volumeUsd < MIN_VOLUME_USD) continue;

    const probability = firstPrice(m);
    if (probability === null) continue;
    if (!m.id) continue;

    markets.push({
      symbol: `PM:${m.id}`,
      id: m.id,
      question,
      probability,
      volumeUsd,
    });
  }

  return { markets, scanned: raw.length };
}

/** Volume stands in for salience: a $19M market is a crowd, a $5k one is not. */
export function tierForVolume(volumeUsd: number): number {
  if (volumeUsd >= 10_000_000) return 1;
  if (volumeUsd >= MIN_VOLUME_USD) return 2;
  return 3;
}
