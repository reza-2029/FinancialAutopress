/**
 * pg_cron posts to these routes over the public internet, so they need a shared
 * secret. Without CRON_SECRET set we refuse rather than defaulting to open —
 * an unauthenticated poll endpoint spends Finnhub quota for anyone who finds it.
 */
export function authorizeCron(req: Request): { ok: true } | { ok: false; status: number; message: string } {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return { ok: false, status: 500, message: "CRON_SECRET is not configured" };
  }

  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";

  if (token !== secret) {
    return { ok: false, status: 401, message: "unauthorized" };
  }
  return { ok: true };
}
