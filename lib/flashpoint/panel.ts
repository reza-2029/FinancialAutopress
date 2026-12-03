import { callTool, openSession, type Session } from "./client";
import { splitResponse } from "./surveys";

/**
 * Synthetic respondents.
 *
 * `create_and_run` builds a fresh persona panel AND runs it through a survey in
 * one call ($0.60). Running an EXISTING panel by id is not available on the
 * direct path — its personas live in the orchestrator's artifact store — so a
 * fresh panel per story is the supported shape, not a workaround.
 *
 * Responses are tagged source=synthetic on Flashpoint's side and never consume
 * real-world quotas. They are a model of opinion, not a measurement of it, and
 * the article must say so.
 */
export interface PanelResult {
  text: string;
  readable: string;
  spentUsd: number;
}

export async function createAndRunPanel(opts: {
  surveyId: string;
  name: string;
  numRespondents: number;
  researchObjective: string;
  context?: string;
  session?: Session;
  /** Long runs are normal: 50 personas answering a full survey take minutes. */
  timeoutMs?: number;
}): Promise<PanelResult> {
  const session = opts.session ?? (await openSession());

  const out = await callTool(
    session,
    "panel",
    {
      action: "create_and_run",
      name: opts.name,
      num_respondents: opts.numRespondents,
      research_objective: opts.researchObjective,
      survey_id: opts.surveyId,
      ...(opts.context ? { context: opts.context } : {}),
    },
    opts.timeoutMs ?? 900_000,
  );

  return {
    text: out.text,
    readable: splitResponse(out.text).readable,
    spentUsd: session.spentUsd,
  };
}
