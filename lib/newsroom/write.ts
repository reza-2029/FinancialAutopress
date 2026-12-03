import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT, buildUserMessage, type ArticleBrief } from "./prompt";

/**
 * Claude Sonnet 5.5. Thinking is adaptive by default on this model — sending
 * `{type: "disabled"}` or a `budget_tokens` budget returns a 400, so neither
 * appears here. Depth is controlled with output_config.effort instead.
 */
const MODEL = "claude-sonnet-5-5";

export interface Article {
  headline: string;
  standfirst: string;
  bodyMarkdown: string;
  methodology: string;
  cohortFindings: { cohort: string; finding: string; n?: number }[];
}

export interface WriteResult {
  article: Article;
  model: string;
  inputTokens: number;
  outputTokens: number;
  raw: unknown;
}

function client(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is not set in .env.local");
  }
  return new Anthropic();
}

/**
 * Parses the model's JSON reply.
 *
 * Deliberately NOT using structured outputs: the exact output_config.format
 * schema shape isn't something to guess at, and a defensive parse with a
 * readable failure is honest about the one thing that can go wrong here.
 */
function parseArticle(text: string): Article {
  const trimmed = text.trim();

  // Tolerate a code fence even though the prompt asks for none.
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : trimmed;

  // Or prose wrapped around the object.
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1) {
    throw new Error(
      `the writer did not return JSON. It began: ${trimmed.slice(0, 160)}`,
    );
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
  } catch (err) {
    throw new Error(`the writer's JSON did not parse: ${String(err)}`);
  }

  const headline = String(parsed.headline ?? "").trim();
  const body = String(parsed.body_markdown ?? "").trim();
  if (!headline || !body) {
    throw new Error("the writer returned no headline or no body");
  }

  const findings = Array.isArray(parsed.cohort_findings)
    ? (parsed.cohort_findings as Record<string, unknown>[]).map((f) => ({
        cohort: String(f.cohort ?? "").trim(),
        finding: String(f.finding ?? "").trim(),
        n: typeof f.n === "number" ? f.n : undefined,
      }))
    : [];

  return {
    headline,
    standfirst: String(parsed.standfirst ?? "").trim(),
    bodyMarkdown: body,
    methodology: String(parsed.methodology ?? "").trim(),
    cohortFindings: findings,
  };
}

export async function writeArticle(brief: ArticleBrief): Promise<WriteResult> {
  const anthropic = client();

  const response = await anthropic.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    // Refusal fallback: on a policy decline the API re-runs the same request
    // on a fallback model inside the same call, rather than simply stopping.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium" },
    system: [
      {
        type: "text",
        text: SYSTEM_PROMPT,
        // The largest, least variable part of every request. Caching it is
        // most of the saving, since only the survey data changes per article.
        cache_control: { type: "ephemeral" },
      },
    ],
    messages: [{ role: "user", content: buildUserMessage(brief) }],
  });

  // Safety classifiers can decline with HTTP 200, so check before reading
  // content — otherwise this fails later with a confusing empty-body error.
  if (response.stop_reason === "refusal") {
    const detail = response.stop_details
      ? ` (${response.stop_details.category ?? "unspecified"})`
      : "";
    throw new Error(`the writer declined to produce this article${detail}`);
  }

  const text = response.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n");

  if (!text.trim()) {
    throw new Error(
      `the writer returned no text (stop_reason: ${response.stop_reason})`,
    );
  }

  return {
    article: parseArticle(text),
    model: response.model,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
    raw: response,
  };
}
