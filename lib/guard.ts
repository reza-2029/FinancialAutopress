import { authorizeCron } from "@/lib/cron-auth";

/**
 * Whether the endpoints that spend money require the shared secret.
 *
 * Off locally so the newsroom buttons work; MUST be on in production. A public
 * app holding a funded wallet key with an open /api/pipeline/run is an open
 * invitation to drain it, and /api/triggers/simulate is worse — it costs
 * nothing to call but every event it creates costs ~$2.50 when the pipeline
 * picks it up.
 */
export const GUARDED = process.env.PIPELINE_REQUIRE_SECRET === "1";

export function guard(req: Request): { ok: true } | { ok: false; status: number; message: string } {
  if (!GUARDED) return { ok: true };
  return authorizeCron(req);
}
