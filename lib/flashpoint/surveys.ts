import { callTool, openSession, type Session } from "./client";

/**
 * Drives `tool_survey`, Flashpoint's single entry point for anything
 * survey-related. It runs its own multi-turn loop internally, so we hand it one
 * fat brief per step rather than chaining individual operations ourselves.
 */

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/**
 * Pulls the ids out of a tool_survey response.
 *
 * Both ids are UUIDs and the conversation_id comes FIRST in the payload, so
 * grabbing "the first UUID" silently yields the conversation and every later
 * call then addresses the wrong object. Read the named fields, and only fall
 * back to a label-anchored regex.
 */
export function extractIds(text: string): {
  conversationId: string | null;
  surveyId: string | null;
} {
  let conversationId: string | null = null;
  let surveyId: string | null = null;

  try {
    const parsed = JSON.parse(text) as Record<string, any>;
    const result = (parsed.result ?? {}) as Record<string, any>;
    conversationId = parsed.conversation_id ?? result.conversation_id ?? null;
    surveyId = result.survey_id ?? parsed.survey_id ?? null;
  } catch {
    // not JSON — fall through to the regexes
  }

  // The agent also states the id in prose, e.g. "**Survey ID:** `f9c1...`".
  if (!surveyId) {
    const m = text.match(new RegExp(`survey[ _]?id\\W{0,12}(${UUID})`, "i"));
    surveyId = m ? m[1] : null;
  }
  if (!conversationId) {
    const m = text.match(new RegExp(`conversation[ _]?id\\W{0,12}(${UUID})`, "i"));
    conversationId = m ? m[1] : null;
  }

  return { conversationId, surveyId };
}

export function findSurveyUrl(text: string): string | null {
  // The stop set must include a literal backslash and an asterisk, not just
  // real whitespace: the agent's reply arrives with escaped newlines ("\\n")
  // and markdown, so a URL at the end of a line otherwise swallows
  // "\\n\\n**Status:**".
  const m = text.match(
    /https?:\/\/[^\s"'`)\]\\*<>]*(?:flashpointopinions\.com|flashpoint\.ai\/s)[^\s"'`)\]\\*<>]*/i,
  );
  if (!m) return null;
  // Trailing punctuation is never part of the URL.
  return m[0].replace(/[.,;:!?]+$/, "");
}

/**
 * Publishing is gated, and the gate wants a fresh confirmation IN ITS OWN TURN
 * — it will not accept the agent carrying a previous "confirm" forward.
 *
 * Observed in practice it takes FOUR: acknowledge the missing QA round, confirm
 * the publish, confirm again because the QA round that runs at end-of-turn
 * mutates the document and invalidates the readiness check, then a separate
 * confirmation for the email send. A cap of 3 published the survey but never
 * mailed it.
 *
 * Each attempt is $0.50, so this stays capped rather than open-ended, and the
 * loop below also stops early when the agent repeats itself — a gate that is
 * not advancing should not be paid six times.
 */
export const MAX_CONFIRM_ATTEMPTS = Number(
  process.env.FLASHPOINT_MAX_CONFIRMS ?? 6,
);

/**
 * Whether the agent is still waiting on a confirmation.
 *
 * Checked BEFORE any success test, because a reply can contain both: the agent
 * announces what it is about to do ("3 invitations will be sent to ...") and
 * then asks for the go-ahead. If it is asking, it has not done it — full stop.
 */
export const asksForConfirmation = (text: string) =>
  /(please\s+)?reply\s*[*"'`\s]*confirm/i.test(text) ||
  /\b(need|needs|needed|require|requires|requiring|awaiting)\b[^.]{0,90}\bconfirmation\b/i.test(
    text,
  ) ||
  /\bconfirm\b[^.]{0,40}\bto\s+(send|publish|proceed)\b/i.test(text);

/**
 * Whether the invitations have actually gone out.
 *
 * Deliberately demands PAST or PERFECT tense. The earlier version matched
 * "invitations will be sent", which is the agent describing its intention, and
 * that false positive stopped the confirm loop one step short of the send.
 */
export const looksSent = (text: string) =>
  /(invitations?|emails?)\b[^.]{0,40}\b(have been|has been|were|was)\s+(sent|delivered|queued)/i.test(
    text,
  ) ||
  /\b(successfully\s+)?sent\s+\d+\s+(invitation|email)/i.test(text) ||
  /\b(invitation|email)s?\s+sent\b/i.test(text) ||
  /\bsent\s+to\s+(all\s+)?\d+\s+recipient/i.test(text);

export const looksPublished = (text: string) =>
  /\b(survey is (live|published)|published and live|now live|is live|status.{0,12}active)\b/i.test(
    text,
  );

export interface CreateOutcome {
  conversationId: string | null;
  surveyId: string | null;
  publicUrl: string | null;
  sent: boolean;
  log: { step: string; text: string; at: string }[];
  spentUsd: number;
}

/**
 * Creates a one-question survey and, when `send` is true, publishes it and
 * mails the invitations.
 *
 * Publishing and sending are destructive, so Flashpoint refuses them on a first
 * ask and waits for a confirming message on the SAME conversation_id. That is
 * why this takes two calls rather than one — we are not bypassing the gate, we
 * are answering it.
 */
export type SurveyMode = "draft" | "publish" | "publish_and_send";

export async function createSurvey(
  question: string,
  emails: string[],
  send: boolean | SurveyMode,
): Promise<CreateOutcome> {
  const mode: SurveyMode =
    typeof send === "string" ? send : send ? "publish_and_send" : "draft";
  const wantsEmail = mode === "publish_and_send";
  const wantsPublish = mode !== "draft";
  const session: Session = await openSession();
  const log: CreateOutcome["log"] = [];
  const record = (step: string, text: string) =>
    log.push({ step, text, at: new Date().toISOString() });

  const buildBrief = [
    `Create a survey from this research brief. Give it a short descriptive name.`,
    ``,
    `--- BRIEF ---`,
    question,
    `--- END BRIEF ---`,
    ``,
    // Deliberately hands the design over: the surveys agent is better at
    // question types, wording, option sets and ordering than a template we
    // write here, and over-specifying wastes the thing we are paying for.
    `Use your own judgement on how many questions to ask, which types to use,`,
    `how to word them and what order to put them in. Keep it neutral and short`,
    `enough to finish in a few minutes, and put any demographics at the end.`,
    `Run surveycheck before publishing.`,
    wantsEmail
      ? [
          ``,
          `Then publish the survey, create an email list containing EXACTLY these`,
          `addresses and no others (do not invent or add any):`,
          emails.map((e) => `  - ${e}`).join("\n"),
          `and send the survey invitation to them.`,
        ].join("\n")
      : wantsPublish
        ? [
            ``,
            `Then publish the survey so it can accept responses.`,
            `Do NOT create an email list and do NOT send any email to anyone —`,
            `this survey will be answered by a synthetic panel, not by people.`,
          ].join("\n")
        : `\nLeave it as a draft. Do not publish and do not send any email.`,
    ``,
    `Report the survey_id and, if published, the public survey URL.`,
  ].join("\n");

  const first = await callTool(session, "tool_survey", { brief: buildBrief });
  record(send ? "create + request publish/send" : "create draft", first.text);

  const ids = extractIds(first.text);
  const conversationId = ids.conversationId;

  let combined = first.text;
  let surveyId = ids.surveyId;
  let sent = false;

  if (wantsPublish) {
    const outcome = await runConfirmLoop(session, conversationId, log);
    combined += "\n" + outcome.combined;
    surveyId = surveyId ?? outcome.surveyId;
    // For a synthetic run there is nothing to mail, so being published
    // IS the success condition.
    sent = wantsEmail ? outcome.sent : outcome.published || outcome.sent;
  }

  return {
    conversationId,
    surveyId,
    publicUrl: findSurveyUrl(combined),
    sent,
    log,
    spentUsd: session.spentUsd,
  };
}

interface ConfirmOutcome {
  combined: string;
  surveyId: string | null;
  sent: boolean;
  published: boolean;
}

/**
 * Sends "confirm" until the agent stops asking, or the cap is reached.
 *
 * Stops as soon as the reply says the invitations went out, so a success never
 * pays for an extra round.
 */
async function runConfirmLoop(
  session: Session,
  conversationId: string | null,
  log: CreateOutcome["log"],
): Promise<ConfirmOutcome> {
  let combined = "";
  let surveyId: string | null = null;
  let published = false;
  let previousReply = "";

  for (let attempt = 1; attempt <= MAX_CONFIRM_ATTEMPTS; attempt++) {
    const confirm = await callTool(session, "tool_survey", {
      brief:
        "confirm\n\nProceed with exactly what was asked earlier in this " +
        "conversation. Treat this message as the explicit confirmation the " +
        "publish gate is waiting for.",
      ...(conversationId ? { conversation_id: conversationId } : {}),
    });

    log.push({
      step: `confirm publish + send (attempt ${attempt}/${MAX_CONFIRM_ATTEMPTS})`,
      text: confirm.text,
      at: new Date().toISOString(),
    });

    combined += "\n" + confirm.text;
    surveyId = surveyId ?? extractIds(confirm.text).surveyId;

    const readable = splitResponse(confirm.text).readable;

    // ORDER MATTERS. A reply often states the intention and then asks for the
    // go-ahead in the same breath, so "is it still asking?" must win.
    if (asksForConfirmation(readable)) {
      published = published || looksPublished(readable);

      // Identical reply twice means the gate is stuck, not advancing. Paying
      // for the same answer again will not change it.
      const fingerprint = readable.slice(-300);
      if (fingerprint === previousReply) {
        return { combined, surveyId, sent: false, published };
      }
      previousReply = fingerprint;
      continue;
    }
    if (looksSent(readable)) {
      return { combined, surveyId, sent: true, published: true };
    }
    // Neither asking nor confirming a send: stop rather than keep paying.
    return {
      combined,
      surveyId,
      sent: false,
      published: published || looksPublished(readable),
    };
  }

  return { combined, surveyId, sent: false, published };
}

/**
 * Finishes a survey that was built but never published — the gate asked for
 * more confirmations than the create path was willing to pay for. Reuses the
 * stored conversation, so the $1.00 already spent on building is not wasted.
 */
export async function confirmAndSend(
  conversationId: string | null,
): Promise<{
  sent: boolean;
  published: boolean;
  publicUrl: string | null;
  log: CreateOutcome["log"];
  spentUsd: number;
}> {
  const session = await openSession();
  const log: CreateOutcome["log"] = [];
  const outcome = await runConfirmLoop(session, conversationId, log);

  return {
    sent: outcome.sent,
    published: outcome.published,
    publicUrl: findSurveyUrl(outcome.combined),
    log,
    spentUsd: session.spentUsd,
  };
}

/**
 * The agent wraps its answer in a task envelope; `result.final_text` is the
 * readable part. Keep both: the text for the page, the payload so a later
 * pipeline can parse counts without paying $0.50 to ask again.
 */
export function splitResponse(text: string): { readable: string; raw: unknown } {
  try {
    const parsed = JSON.parse(text) as Record<string, any>;
    const readable =
      parsed?.result?.final_text ?? parsed?.reply ?? parsed?.final_text ?? text;
    return { readable: String(readable), raw: parsed };
  } catch {
    return { readable: text, raw: null };
  }
}

/** Asks the agent for the response count and answer distribution. */
export async function fetchResults(
  surveyId: string,
  conversationId: string | null,
): Promise<{ text: string; raw: unknown; spentUsd: number }> {
  const session = await openSession();

  const out = await callTool(session, "tool_survey", {
    brief:
      `For survey ${surveyId}: how many responses have been collected so far, ` +
      `and what is the answer distribution for each question? Give counts and ` +
      `percentages for each answer option, and quote any open-text answers ` +
      `verbatim.\n\n` +
      `Then, for every opinion question, also give a CROSSTAB against each ` +
      `demographic question in the survey — age bracket, years investing, and ` +
      `occupation or industry if collected. Present each crosstab as its own ` +
      `markdown table with cohorts as columns and answer options as rows, ` +
      `using RAW COUNTS, not percentages, and show the base size of every ` +
      `cohort. Where a cohort has too few respondents to report, say so ` +
      `rather than omitting it.\n\n` +
      `If there are no responses yet, say so plainly.`,
    survey_id: surveyId,
    ...(conversationId ? { conversation_id: conversationId } : {}),
  });

  const { readable, raw } = splitResponse(out.text);
  return { text: readable, raw, spentUsd: session.spentUsd };
}
