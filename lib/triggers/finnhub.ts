import type { Observation } from "./types";

const BASE = "https://finnhub.io/api/v1";

export interface QuoteResult {
  symbol: string;
  observation: Observation | null;
  error?: string;
}

export interface FetchQuotesResult {
  quotes: QuoteResult[];
  apiCalls: number;
  /** Lowest X-Ratelimit-Remaining seen. Null if the header was absent. */
  rateLimitRemaining: number | null;
}

interface FinnhubQuote {
  c: number; // current
  d: number | null; // change
  dp: number | null; // percent change vs previous close
  pc: number; // previous close
  t: number; // unix seconds
}

function apiKey(): string {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) {
    throw new Error(
      "FINNHUB_API_KEY is not set. Get a free key at finnhub.io and add it " +
        "to .env.local (see .env.example).",
    );
  }
  return key;
}

/**
 * One symbol, one call. `dp` is percent change versus the previous close —
 * cumulative from the open, not a tick-to-tick delta, which is exactly why
 * hourly polling still catches a full-day move.
 */
export async function fetchQuote(
  symbol: string,
  signal?: AbortSignal,
): Promise<{ result: QuoteResult; rateLimitRemaining: number | null }> {
  const url = `${BASE}/quote?symbol=${encodeURIComponent(symbol)}&token=${apiKey()}`;

  let res: Response;
  try {
    res = await fetch(url, { signal, cache: "no-store" });
  } catch (err) {
    return {
      result: { symbol, observation: null, error: `network: ${String(err)}` },
      rateLimitRemaining: null,
    };
  }

  const remainingRaw = res.headers.get("x-ratelimit-remaining");
  const rateLimitRemaining = remainingRaw === null ? null : Number(remainingRaw);

  if (res.status === 429) {
    return {
      result: { symbol, observation: null, error: "rate_limited" },
      rateLimitRemaining,
    };
  }
  if (!res.ok) {
    return {
      result: { symbol, observation: null, error: `http_${res.status}` },
      rateLimitRemaining,
    };
  }

  const q = (await res.json()) as FinnhubQuote;

  // Finnhub answers an unknown or unentitled symbol with all zeros rather than
  // an error, so treat that as missing data instead of a 0% move.
  if (!q || (q.c === 0 && q.pc === 0)) {
    return {
      result: { symbol, observation: null, error: "no_data" },
      rateLimitRemaining,
    };
  }

  const percentChange =
    q.dp !== null && q.dp !== undefined
      ? q.dp
      : q.pc
        ? ((q.c - q.pc) / q.pc) * 100
        : 0;

  return {
    result: {
      symbol,
      observation: {
        symbol,
        ts: q.t ? new Date(q.t * 1000) : new Date(),
        price: q.c,
        percentChange,
        prevClose: q.pc ?? null,
        source: "finnhub",
      },
    },
    rateLimitRemaining,
  };
}

/**
 * Polls a watchlist with bounded concurrency. ~35 symbols is a single burst
 * well inside the free tier's 60/min ceiling, so this stays simple.
 */
export async function fetchQuotes(
  symbols: string[],
  concurrency = 5,
): Promise<FetchQuotesResult> {
  const quotes: QuoteResult[] = [];
  let apiCalls = 0;
  let rateLimitRemaining: number | null = null;

  const queue = [...symbols];
  const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
    for (;;) {
      const symbol = queue.shift();
      if (!symbol) return;
      const { result, rateLimitRemaining: rem } = await fetchQuote(symbol);
      apiCalls += 1;
      quotes.push(result);
      if (rem !== null) {
        rateLimitRemaining =
          rateLimitRemaining === null ? rem : Math.min(rateLimitRemaining, rem);
      }
    }
  });

  await Promise.all(workers);
  return { quotes, apiCalls, rateLimitRemaining };
}
