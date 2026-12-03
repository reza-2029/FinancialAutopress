import { authorizeCron } from "@/lib/cron-auth";
import { getAdmin } from "@/lib/admin";

export type GuardResult = { ok: true } | { ok: false; status: number; message: string };

/**
 * Gate for every endpoint that spends money or exposes the newsroom.
 *
 * Two ways in, and never open:
 *  - `Authorization: Bearer <CRON_SECRET>` -> the scheduled GitHub Actions jobs.
 *  - a signed-in admin session (Clerk cookie) -> the admin panel's buttons.
 *
 * A request that presents a bearer token is judged on that token alone, so a
 * wrong secret is a 401 rather than falling through to the session check.
 */
export async function guard(req: Request): Promise<GuardResult> {
  if ((req.headers.get("authorization") ?? "").startsWith("Bearer ")) {
    return authorizeCron(req);
  }
  if (await getAdmin()) return { ok: true };
  return { ok: false, status: 401, message: "admin sign-in required" };
}

/** For route handlers: returns a Response to send back, or null to continue. */
export async function denied(req: Request): Promise<Response | null> {
  const r = await guard(req);
  return r.ok ? null : Response.json({ error: r.message }, { status: r.status });
}
