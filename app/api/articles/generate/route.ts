import { guard } from "@/lib/guard";
import { get } from "@/lib/flashpoint/store";
import { assertWritable, saveArticle } from "@/lib/newsroom/store";
import { writeArticle } from "@/lib/newsroom/write";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request) {
  // Spends money (Anthropic tokens), so it is closed in production.
  const auth = await guard(req);
  if (!auth.ok) {
    return Response.json({ error: auth.message }, { status: auth.status });
  }

  let body: { surveyId?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "body must be JSON" }, { status: 400 });
  }

  const survey = body.surveyId ? await get(body.surveyId) : undefined;
  if (!survey) return Response.json({ error: "unknown survey" }, { status: 404 });

  if (!survey.results) {
    return Response.json(
      {
        error:
          "This survey has no results yet. Fetch the results first — there is " +
          "nothing to write an article from.",
      },
      { status: 400 },
    );
  }

  try {
    // Check storage FIRST: the writer costs money, so a broken schema should
    // fail for free rather than after an article has been generated.
    await assertWritable();

    const written = await writeArticle({
      question: survey.question,
      resultsText: survey.results,
      fieldedAt: survey.createdAt,
      recipientCount: survey.emails.length,
    });

    const record = await saveArticle({
      surveyId: survey.id,
      article: written.article,
      model: written.model,
      inputTokens: written.inputTokens,
      outputTokens: written.outputTokens,
      raw: written.raw,
    });

    return Response.json({ ok: true, article: record });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
