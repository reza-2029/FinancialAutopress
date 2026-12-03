import { guard } from "@/lib/guard";
import { confirmAndSend } from "@/lib/flashpoint/surveys";
import { get, put } from "@/lib/flashpoint/store";
import { serviceClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Resumes a survey that was built but never published.
 *
 * The publish gate wants a fresh confirmation in its own turn and sometimes
 * asks more than once; the create path pays for a bounded number of attempts
 * and then stops. This finishes the job on the stored conversation so the money
 * already spent building the survey is not thrown away.
 */
export async function POST(req: Request) {
  // Spends money ($0.50+ per confirm attempt), so it is closed in production.
  const auth = await guard(req);
  if (!auth.ok) {
    return Response.json({ error: auth.message }, { status: auth.status });
  }

  let body: { id?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "body must be JSON" }, { status: 400 });
  }

  const record = body.id ? await get(body.id) : undefined;
  if (!record) return Response.json({ error: "unknown survey" }, { status: 404 });
  if (record.sent) {
    return Response.json({ error: "already sent" }, { status: 400 });
  }
  if (!record.conversationId) {
    return Response.json(
      { error: "no conversation id stored, so the build cannot be resumed" },
      { status: 400 },
    );
  }

  try {
    const outcome = await confirmAndSend(record.conversationId);
    record.sent = outcome.sent;
    record.sentAt = outcome.sent ? new Date().toISOString() : record.sentAt;
    record.publicUrl = outcome.publicUrl ?? record.publicUrl;
    record.agentLog = [...record.agentLog, ...outcome.log];
    record.spentUsd += outcome.spentUsd;
    record.error = outcome.sent
      ? null
      : "The publish gate did not confirm the send. Try again, or publish from the Flashpoint web app.";
    await put(record);

    // A story whose send failed was marked 'failed'; once the invitations are
    // out it belongs back in flight, or the publish phase will never pick it up.
    if (outcome.sent && record.eventId) {
      await serviceClient()
        .from("events")
        .update({ status: "surveying" })
        .eq("id", record.eventId);
    }

    return Response.json({ ok: outcome.sent, survey: record });
  } catch (err) {
    record.error = err instanceof Error ? err.message : String(err);
    try {
      await put(record);
    } catch {
      // best-effort
    }
    return Response.json({ ok: false, survey: record }, { status: 500 });
  }
}
