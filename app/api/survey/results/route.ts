import { fetchResults } from "@/lib/flashpoint/surveys";
import { get, put } from "@/lib/flashpoint/store";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request) {
  let body: { id?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "body must be JSON" }, { status: 400 });
  }

  const record = body.id ? await get(body.id) : undefined;
  if (!record) return Response.json({ error: "unknown survey" }, { status: 404 });
  if (!record.surveyId) {
    return Response.json(
      { error: "No survey id was captured, so results cannot be fetched." },
      { status: 400 },
    );
  }

  try {
    const { text, raw, spentUsd } = await fetchResults(
      record.surveyId,
      record.conversationId,
    );
    record.results = text;
    record.resultsRaw = raw;
    record.resultsAt = new Date().toISOString();
    record.spentUsd += spentUsd;
    await put(record);
    return Response.json({ ok: true, survey: record });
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
