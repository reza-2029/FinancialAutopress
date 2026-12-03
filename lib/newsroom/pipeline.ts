import { randomUUID } from "node:crypto";
import { createSurvey, fetchResults } from "@/lib/flashpoint/surveys";
import { get, listAwaitingResults, put, type SurveyRecord } from "@/lib/flashpoint/store";
import { serviceClient } from "@/lib/supabase";
import { writeBrief, type TriggerEvent } from "./brief";
import {
  MAX_RESULTS_ATTEMPTS,
  MAX_STORIES_PER_RUN,
  MIN_WAIT_MINUTES,
  RECIPIENTS,
} from "./config";
import { noResponsesYet, responseCount } from "./readiness";
import { captureYield } from "@/lib/learning/capture";
import { assertWritable, saveArticle } from "./store";
import { writeArticle } from "./write";

/**
 * The autonomous loop, in two phases.
 *
 * Phase A (commission) runs when a trigger fires: claim the event, have Claude
 * write the research brief, hand it to Flashpoint to design and email.
 *
 * Phase B (publish) runs later, because humans need time to answer and asking
 * for results costs $0.50 each time. It is deliberately a separate pass rather
 * than a wait inside phase A — a request that blocks for an hour is a request
 * that times out.
 */

interface EventRow {
  id: string;
  kind: string;
  symbol: string | null;
  company_name: string | null;
  sector: string | null;
  percent_change: number | null;
  sigma: number | null;
  direction: string | null;
  score: number;
  survey_angle: string | null;
  context: Record<string, unknown> | null;
}

const toTriggerEvent = (r: EventRow): TriggerEvent => ({
  kind: r.kind,
  symbol: r.symbol,
  companyName: r.company_name,
  sector: r.sector,
  percentChange: r.percent_change === null ? null : Number(r.percent_change),
  sigma: r.sigma === null ? null : Number(r.sigma),
  direction: r.direction,
  score: Number(r.score),
  surveyAngle: r.survey_angle,
  context: r.context ?? {},
});

export interface CommissionOutcome {
  eventId: string;
  symbol: string | null;
  brief: string;
  surveyRecordId: string;
  flashpointSurveyId: string | null;
  sent: boolean;
  spentUsd: number;
  error?: string;
}

/** Phase A. Claims the highest-scoring unclaimed event and fields a survey. */
export async function commissionNextStory(): Promise<CommissionOutcome | null> {
  const sb = serviceClient();

  // Atomic claim — two concurrent runs can never take the same event.
  const { data: claimed, error: claimErr } = await sb.rpc("claim_next_event");
  if (claimErr) throw new Error(`claiming an event failed: ${claimErr.message}`);

  const rows = (claimed ?? []) as EventRow[];
  if (rows.length === 0) return null;

  const row = rows[0];
  const event = toTriggerEvent(row);

  const record: SurveyRecord = {
    id: randomUUID(),
    eventId: row.id,
    sentAt: null,
    resultsAttempts: 0,
    question: "",
    emails: RECIPIENTS,
    conversationId: null,
    surveyId: null,
    publicUrl: null,
    sent: false,
    createdAt: new Date().toISOString(),
    agentLog: [],
    results: null,
    resultsRaw: null,
    resultsAt: null,
    spentUsd: 0,
    error: null,
  };

  try {
    // 1. Claude writes the brief a researcher would have typed.
    const { brief } = await writeBrief(event);
    record.question = brief;

    // 2. Flashpoint designs, publishes and emails it.
    const outcome = await createSurvey(brief, RECIPIENTS, true);
    record.conversationId = outcome.conversationId;
    record.surveyId = outcome.surveyId;
    record.publicUrl = outcome.publicUrl;
    record.sent = outcome.sent;
    record.sentAt = outcome.sent ? new Date().toISOString() : null;
    record.agentLog = outcome.log;
    record.spentUsd = outcome.spentUsd;

    if (!outcome.sent) {
      record.error =
        "The publish gate did not confirm the send. Resume it from the newsroom.";
    }

    await put(record);

    // Move the event along only if it actually went out; otherwise leave it
    // claimed so the problem is visible rather than silently 'surveying'.
    await sb
      .from("events")
      .update({ status: outcome.sent ? "surveying" : "failed" })
      .eq("id", row.id);

    return {
      eventId: row.id,
      symbol: row.symbol,
      brief,
      surveyRecordId: record.id,
      flashpointSurveyId: record.surveyId,
      sent: record.sent,
      spentUsd: record.spentUsd,
      error: record.error ?? undefined,
    };
  } catch (err) {
    record.error = err instanceof Error ? err.message : String(err);
    try {
      await put(record);
      await sb.from("events").update({ status: "failed" }).eq("id", row.id);
    } catch {
      // best effort
    }
    return {
      eventId: row.id,
      symbol: row.symbol,
      brief: record.question,
      surveyRecordId: record.id,
      flashpointSurveyId: null,
      sent: false,
      spentUsd: record.spentUsd,
      error: record.error,
    };
  }
}

export interface PublishOutcome {
  surveyRecordId: string;
  eventId: string | null;
  responses: number | null;
  published: boolean;
  headline?: string;
  reason?: string;
  spentUsd: number;
  /** The grade this story earned, 0..1. Null when it could not be computed. */
  storyYield?: number | null;
}

/** Phase B. Fetches results for one waiting survey and writes the article. */
export async function publishNextStory(): Promise<PublishOutcome | null> {
  const sb = serviceClient();

  const waiting = await listAwaitingResults(MIN_WAIT_MINUTES, MAX_RESULTS_ATTEMPTS);
  if (waiting.length === 0) return null;

  const survey = waiting[0];
  if (!survey.surveyId) {
    return {
      surveyRecordId: survey.id,
      eventId: survey.eventId,
      responses: null,
      published: false,
      reason: "no Flashpoint survey id was captured",
      spentUsd: 0,
    };
  }

  // Fail free if storage is broken, rather than after paying to write.
  await assertWritable();

  const { text, raw, spentUsd } = await fetchResults(survey.surveyId, survey.conversationId);

  const fresh = (await get(survey.id)) ?? survey;
  fresh.resultsAttempts = survey.resultsAttempts + 1;
  fresh.spentUsd += spentUsd;

  // Nobody has answered yet: record the attempt and leave it for next time.
  if (noResponsesYet(text)) {
    await put(fresh);
    return {
      surveyRecordId: survey.id,
      eventId: survey.eventId,
      responses: 0,
      published: false,
      reason: `no responses yet (attempt ${fresh.resultsAttempts}/${MAX_RESULTS_ATTEMPTS})`,
      spentUsd,
    };
  }

  fresh.results = text;
  fresh.resultsRaw = raw;
  fresh.resultsAt = new Date().toISOString();
  await put(fresh);

  const written = await writeArticle({
    question: survey.question,
    resultsText: text,
    fieldedAt: survey.sentAt ?? survey.createdAt,
    recipientCount: survey.emails.length,
  });

  const article = await saveArticle({
    surveyId: survey.id,
    eventId: survey.eventId,
    article: written.article,
    model: written.model,
    inputTokens: written.inputTokens,
    outputTokens: written.outputTokens,
    raw: written.raw,
  });

  if (survey.eventId) {
    await sb
      .from("events")
      .update({ status: "published", published_at: new Date().toISOString() })
      .eq("id", survey.eventId);
  }

  // Close the feedback loop. Last, and deliberately unable to fail the run:
  // the article is already stored and the money is already spent.
  const graded = await captureYield(sb, {
    eventId: survey.eventId,
    surveyId: survey.surveyId,
    resultsText: text,
  });

  return {
    surveyRecordId: survey.id,
    eventId: survey.eventId,
    responses: responseCount(text),
    published: true,
    headline: article.headline,
    spentUsd,
    storyYield: graded?.yield ?? null,
  };
}

/** Commission up to the configured ceiling, then try to publish one. */
export async function runPipeline(): Promise<{
  commissioned: CommissionOutcome[];
  published: PublishOutcome | null;
}> {
  const commissioned: CommissionOutcome[] = [];
  for (let i = 0; i < MAX_STORIES_PER_RUN; i++) {
    const out = await commissionNextStory();
    if (!out) break;
    commissioned.push(out);
  }
  const published = await publishNextStory();
  return { commissioned, published };
}
