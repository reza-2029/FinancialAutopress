import { serviceClient } from "@/lib/supabase";
import type { Article } from "./write";

export interface ArticleRecord extends Article {
  id: string;
  createdAt: string;
  surveyId: string | null;
  eventId: string | null;
  /** The trigger that commissioned the story, for the newspaper's kicker. */
  trigger: {
    kind: string;
    symbol: string | null;
    percentChange: number | null;
    score: number | null;
  } | null;
  question: string | null;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
}

interface Row {
  id: string;
  created_at: string;
  survey_id: string | null;
  event_id: string | null;
  headline: string;
  standfirst: string | null;
  body_markdown: string;
  methodology: string | null;
  cohort_findings: Article["cohortFindings"] | null;
  model: string;
  input_tokens: number | null;
  output_tokens: number | null;
  manual_surveys?: { question: string } | null;
  events?: {
    kind: string;
    symbol: string | null;
    percent_change: number | null;
    score: number | null;
  } | null;
}

const toRecord = (r: Row): ArticleRecord => ({
  id: r.id,
  createdAt: r.created_at,
  surveyId: r.survey_id,
  eventId: r.event_id,
  trigger: r.events
    ? {
        kind: r.events.kind,
        symbol: r.events.symbol,
        percentChange:
          r.events.percent_change === null ? null : Number(r.events.percent_change),
        score: r.events.score === null ? null : Number(r.events.score),
      }
    : null,
  question: r.manual_surveys?.question ?? null,
  headline: r.headline,
  standfirst: r.standfirst ?? "",
  bodyMarkdown: r.body_markdown,
  methodology: r.methodology ?? "",
  cohortFindings: r.cohort_findings ?? [],
  model: r.model,
  inputTokens: r.input_tokens,
  outputTokens: r.output_tokens,
});

/**
 * Confirms the table exists and the expected columns are visible, BEFORE the
 * writer is called. Without this, a schema problem is only discovered after
 * Claude has already written (and been billed for) a piece that then cannot be
 * saved — which is exactly what happened with the `articles` name collision.
 */
export async function assertWritable(): Promise<void> {
  const sb = serviceClient();
  const { error } = await sb
    .from("bellwether_articles")
    .select("id, headline, body_markdown, cohort_findings")
    .limit(1);

  if (error) {
    throw new Error(
      `the articles table is not ready, so nothing was written or billed: ` +
        `${error.message} — run supabase/migrations/0003_bellwether_articles.sql ` +
        `in the SQL editor`,
    );
  }
}

export async function saveArticle(input: {
  surveyId: string | null;
  eventId?: string | null;
  article: Article;
  model: string;
  inputTokens: number;
  outputTokens: number;
  raw: unknown;
}): Promise<ArticleRecord> {
  const sb = serviceClient();
  const { data, error } = await sb
    .from("bellwether_articles")
    .insert({
      survey_id: input.surveyId,
      event_id: input.eventId ?? null,
      headline: input.article.headline,
      standfirst: input.article.standfirst,
      body_markdown: input.article.bodyMarkdown,
      methodology: input.article.methodology,
      cohort_findings: input.article.cohortFindings,
      model: input.model,
      input_tokens: input.inputTokens,
      output_tokens: input.outputTokens,
      raw_response: input.raw as never,
    })
    .select("*")
    .single();

  if (error) {
    const hint = error.message.includes("bellwether_articles")
      ? " — run supabase/migrations/0003_bellwether_articles.sql in the SQL editor"
      : "";
    throw new Error(`saving the article failed: ${error.message}${hint}`);
  }
  return toRecord(data as Row);
}

export async function listArticles(): Promise<ArticleRecord[]> {
  const sb = serviceClient();
  // Joined so the newspaper can show what was actually asked.
  const { data, error } = await sb
    .from("bellwether_articles")
    .select("*, manual_surveys(question), events(kind, symbol, percent_change, score)")
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) throw new Error(`listing articles failed: ${error.message}`);
  return ((data ?? []) as Row[]).map(toRecord);
}
