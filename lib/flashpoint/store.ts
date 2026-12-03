import { serviceClient } from "@/lib/supabase";

/**
 * Supabase-backed store for the manual surveys.
 *
 * Replaces the earlier in-memory Map, which lost everything on a dev-server
 * restart or hot reload — so a survey created a minute ago vanished and its
 * results could no longer be fetched. Persisting it also means a response that
 * arrives tomorrow still has somewhere to land.
 */

export interface SurveyRecord {
  id: string;
  /** The market event that commissioned this survey. null for manual ones. */
  eventId: string | null;
  sentAt: string | null;
  /** Fetching results costs $0.50, so attempts are counted and bounded. */
  resultsAttempts: number;
  question: string;
  emails: string[];
  conversationId: string | null;
  surveyId: string | null;
  publicUrl: string | null;
  sent: boolean;
  createdAt: string;
  agentLog: { step: string; text: string; at: string }[];
  results: string | null;
  resultsRaw: unknown | null;
  resultsAt: string | null;
  spentUsd: number;
  error: string | null;
}

interface Row {
  id: string;
  created_at: string;
  event_id: string | null;
  sent_at: string | null;
  results_attempts: number | null;
  question: string;
  emails: string[] | null;
  flashpoint_survey_id: string | null;
  conversation_id: string | null;
  public_url: string | null;
  sent: boolean;
  results_text: string | null;
  results_raw: unknown | null;
  results_at: string | null;
  agent_log: SurveyRecord["agentLog"] | null;
  spent_usd: number | string;
  error: string | null;
}

const toRecord = (r: Row): SurveyRecord => ({
  id: r.id,
  eventId: r.event_id,
  sentAt: r.sent_at,
  resultsAttempts: r.results_attempts ?? 0,
  question: r.question,
  emails: r.emails ?? [],
  conversationId: r.conversation_id,
  surveyId: r.flashpoint_survey_id,
  publicUrl: r.public_url,
  sent: r.sent,
  createdAt: r.created_at,
  agentLog: r.agent_log ?? [],
  results: r.results_text,
  resultsRaw: r.results_raw,
  resultsAt: r.results_at,
  spentUsd: Number(r.spent_usd ?? 0),
  error: r.error,
});

const toRow = (s: SurveyRecord) => ({
  id: s.id,
  event_id: s.eventId,
  sent_at: s.sentAt,
  results_attempts: s.resultsAttempts,
  created_at: s.createdAt,
  question: s.question,
  emails: s.emails,
  flashpoint_survey_id: s.surveyId,
  conversation_id: s.conversationId,
  public_url: s.publicUrl,
  sent: s.sent,
  results_text: s.results,
  results_raw: s.resultsRaw ?? null,
  results_at: s.resultsAt,
  agent_log: s.agentLog,
  spent_usd: s.spentUsd,
  error: s.error,
});

export async function put(record: SurveyRecord): Promise<void> {
  const sb = serviceClient();
  const { error } = await sb
    .from("manual_surveys")
    .upsert(toRow(record), { onConflict: "id" });

  if (error) {
    // Name the likely cause rather than leaking a raw PostgREST code: the table
    // not existing is by far the most common reason this fails.
    const hint = error.message.includes("manual_surveys")
      ? " — run supabase/migrations/0002_manual_surveys.sql in the SQL editor"
      : "";
    throw new Error(`saving the survey failed: ${error.message}${hint}`);
  }
}

export async function get(id: string): Promise<SurveyRecord | undefined> {
  const sb = serviceClient();
  const { data, error } = await sb
    .from("manual_surveys")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`loading the survey failed: ${error.message}`);
  return data ? toRecord(data as Row) : undefined;
}

export async function list(): Promise<SurveyRecord[]> {
  const sb = serviceClient();
  const { data, error } = await sb
    .from("manual_surveys")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) throw new Error(`listing surveys failed: ${error.message}`);
  return ((data ?? []) as Row[]).map(toRecord);
}

/**
 * Surveys fielded by the pipeline that are waiting on responses.
 *
 * `minAgeMinutes` keeps us from asking for results seconds after the
 * invitations went out, and `maxAttempts` stops an unanswered survey billing
 * $0.50 an hour forever.
 */
export async function listAwaitingResults(
  minAgeMinutes: number,
  maxAttempts: number,
): Promise<SurveyRecord[]> {
  const sb = serviceClient();
  const cutoff = new Date(Date.now() - minAgeMinutes * 60_000).toISOString();

  const { data, error } = await sb
    .from("manual_surveys")
    .select("*")
    .not("event_id", "is", null)
    .is("results_text", null)
    .eq("sent", true)
    .lt("sent_at", cutoff)
    .lt("results_attempts", maxAttempts)
    .order("sent_at", { ascending: true })
    .limit(5);

  if (error) throw new Error(`listing awaiting surveys failed: ${error.message}`);
  return ((data ?? []) as Row[]).map(toRecord);
}
