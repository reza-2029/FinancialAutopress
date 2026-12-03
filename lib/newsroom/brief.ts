import Anthropic from "@anthropic-ai/sdk";

/**
 * Turns a market trigger into a research brief.
 *
 * This replaces the human typing a question. The trigger layer already knows
 * what moved and how unusual it was; this writes the brief a researcher would
 * have written from that, in the loose style the surveys agent designs best
 * from — context and intent, never a question list.
 */
const MODEL = "claude-sonnet-5-5";

const SYSTEM = `You are the assignment desk of FINANCIAL AUTOPRESS, a financial newspaper whose every
story is built on a survey it just ran.

You receive a market event that cleared our newsworthiness threshold. You write the
RESEARCH BRIEF that gets handed to a survey-design agent. You do not write questions —
the survey agent is better at that than you are, and over-specifying wastes it.

A good brief is 4-6 sentences and contains exactly five things:

1. The event, with its number and why it is unusual (use the sigma figure if given).
2. That this is for a flash read in a financial newspaper.
3. What we want to learn — always including what respondents would *do*, not only how
   they feel. Stated behaviour makes a better story than sentiment and can be checked
   against reality later.
4. A request for age bracket, how long they have been investing, where they get their
   financial news, and whether they would pay for survey-based research. The last two are
   audience research, not filler.
5. The primary comparison we care about, named explicitly — usually younger versus older
   investors. Committing to it before seeing the data is what stops the eventual headline
   being whatever happened to look surprising.

Write neutrally. Do not imply what the answer should be, do not editorialise about the
event, and never suggest the market is about to do anything.

Return ONLY the brief as plain prose. No preamble, no headings, no JSON, no quotes
around it.`;

export interface TriggerEvent {
  kind: string;
  symbol: string | null;
  companyName: string | null;
  sector: string | null;
  percentChange: number | null;
  sigma: number | null;
  direction: string | null;
  score: number;
  surveyAngle: string | null;
  context: Record<string, unknown>;
}

export interface BriefResult {
  brief: string;
  inputTokens: number;
  outputTokens: number;
}

export async function writeBrief(event: TriggerEvent): Promise<BriefResult> {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is not set in .env.local");
  }
  const anthropic = new Anthropic();

  const facts = [
    `kind: ${event.kind}`,
    event.symbol ? `symbol: ${event.symbol}` : null,
    event.companyName ? `name: ${event.companyName}` : null,
    event.sector ? `sector: ${event.sector}` : null,
    event.percentChange !== null
      ? `move: ${event.percentChange > 0 ? "+" : ""}${event.percentChange.toFixed(2)}%`
      : null,
    event.sigma !== null ? `that is ${event.sigma.toFixed(1)} sigma for this symbol` : null,
    event.direction ? `direction: ${event.direction}` : null,
    `newsworthiness score: ${event.score}`,
    event.surveyAngle ? `the trigger layer's suggested angle: ${event.surveyAngle}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const response = await anthropic.beta.messages.create({
    model: MODEL,
    max_tokens: 2000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low" },
    system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
    messages: [
      {
        role: "user",
        content: `A trigger fired. Write the research brief.\n\n${facts}`,
      },
    ],
  });

  if (response.stop_reason === "refusal") {
    throw new Error(
      `the assignment desk declined this event (${response.stop_details?.category ?? "unspecified"})`,
    );
  }

  const brief = response.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();

  if (!brief) throw new Error("the assignment desk returned no brief");

  return {
    brief,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
  };
}
