/**
 * One complete story, answered by a synthetic panel instead of by email.
 *
 *   npm run story
 *   npm run story -- --n 50
 *
 * Runs locally on purpose: `panel create_and_run` can take several minutes for
 * 50 personas, well past the 300s ceiling a Vercel function gets.
 *
 * Wallet cost: ~$0.50 to design and publish, ~$0.50 per confirmation the
 * publish gate demands, ~$0.60 for the panel, ~$0.50 for the results.
 * The brief and the article are billed to ANTHROPIC_API_KEY instead.
 */
import "./load-env";
import { createClient } from "@supabase/supabase-js";
import { createAndRunPanel } from "../lib/flashpoint/panel";
import { createSurvey, fetchResults } from "../lib/flashpoint/surveys";
import { writeBrief, type TriggerEvent } from "../lib/newsroom/brief";
import { assertWritable, saveArticle } from "../lib/newsroom/store";
import { writeArticle } from "../lib/newsroom/write";

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const N = Number(arg("n", "50"));

function step(label: string) {
  console.log(`\n── ${label} ${"─".repeat(Math.max(0, 58 - label.length))}`);
}

function indent(text: string, lines = 30): string {
  return text
    .split("\n")
    .slice(0, lines)
    .map((l) => `  ${l}`)
    .join("\n");
}

async function main() {
  if (!Number.isFinite(N) || N < 1 || N > 200) {
    throw new Error(`--n must be between 1 and 200, got ${arg("n", "50")}`);
  }

  // Fail free rather than after paying: if the article can't be stored, there
  // is no point spending four Flashpoint calls to produce one.
  await assertWritable();

  const sb = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false } },
  );

  let spent = 0;

  // 1. The trigger. Injected rather than detected: macro_release is the one
  //    class with no polling path, and this is a deliberate test of the rest
  //    of the pipeline, not of the detector.
  step("1. trigger fires");
  const event: TriggerEvent = {
    kind: "macro_release",
    symbol: "DFEDTARU",
    companyName: "Federal Reserve target rate",
    sector: null,
    percentChange: null,
    sigma: null,
    direction: "drop",
    score: 86,
    surveyAngle:
      "The Fed cut its target rate by 25bp, the third consecutive cut, taking " +
      "the upper bound to 3.50%. Do retail investors believe the cutting cycle " +
      "is nearly over, and does that belief split by age and by investing " +
      "experience?",
    context: {
      series: "DFEDTARU",
      decision: "25bp cut",
      new_upper_bound_pct: 3.5,
      prior_upper_bound_pct: 3.75,
      consecutive_cuts: 3,
      source: "FOMC statement",
    },
  };

  const { data: inserted, error: insErr } = await sb
    .from("events")
    .insert({
      kind: event.kind,
      symbol: event.symbol,
      company_name: event.companyName,
      asset_class: "macro",
      direction: event.direction,
      score: event.score,
      context: event.context,
      survey_angle: event.surveyAngle,
      status: "claimed",
      claimed_at: new Date().toISOString(),
      is_simulated: true,
    })
    .select("id")
    .single();
  if (insErr) throw new Error(`event insert: ${insErr.message}`);
  const eventId = (inserted as { id: string }).id;
  console.log(`  event ${eventId}`);
  console.log(`  ${event.kind}  ${event.symbol}  score ${event.score}`);

  // 2. Claude writes the research brief a human editor would otherwise type.
  step("2. assignment desk writes the brief");
  const { brief } = await writeBrief(event);
  console.log(indent(brief));

  // 3. Flashpoint designs the instrument and publishes it. No email list:
  //    a synthetic panel answers it instead of our three inboxes.
  step("3. Flashpoint designs and publishes it (no email)");
  const survey = await createSurvey(brief, [], "publish");
  spent += survey.spentUsd;
  console.log(`  survey_id  ${survey.surveyId ?? "—"}`);
  console.log(`  published  ${survey.sent}`);
  console.log(`  url        ${survey.publicUrl ?? "—"}`);
  console.log(`  spent      $${survey.spentUsd.toFixed(2)}`);
  if (!survey.surveyId) {
    throw new Error("no survey id was captured; nothing to field");
  }
  if (!survey.sent) {
    throw new Error("the survey never published, so a panel cannot answer it");
  }

  // 4. The panel answers. This is the slow step — minutes, not seconds.
  step(`4. ${N} synthetic respondents answer`);
  const t0 = Date.now();
  const panel = await createAndRunPanel({
    surveyId: survey.surveyId,
    name: `Rate-decision panel (n=${N})`,
    numRespondents: N,
    researchObjective: brief,
    context:
      "US retail investors who hold a brokerage account, spread across age " +
      "brackets from 18 to 70+, across investing experience from under a year " +
      "to over twenty years, and across a realistic range of household incomes.",
  });
  spent += panel.spentUsd;
  console.log(`  ${Math.round((Date.now() - t0) / 1000)}s   spent $${panel.spentUsd.toFixed(2)}`);
  console.log(indent(panel.readable, 20));

  // 5. Results.
  step("5. results");
  const results = await fetchResults(survey.surveyId, survey.conversationId);
  spent += results.spentUsd;
  console.log(`  spent $${results.spentUsd.toFixed(2)}`);
  console.log(indent(results.text));

  // 6. The article. The synthetic provenance is not a footnote we can leave to
  //    the writer's discretion — it changes what the piece is allowed to claim.
  step("6. article");
  const written = await writeArticle({
    question:
      brief +
      "\n\n## Provenance — this governs what the piece may claim\n" +
      `Every one of the ${N} respondents is a SYNTHETIC AI persona, not a real ` +
      "person. Say so plainly in the standfirst or the opening paragraphs, and " +
      "again in the methodology. This is a directional model of how opinion " +
      "would likely split, not a measurement of what anyone actually thinks. " +
      "Do not describe the respondents as investors, people, or a sample of " +
      "the public; do not generalise from them to any real population.",
    resultsText: results.text,
    fieldedAt: new Date().toISOString(),
    recipientCount: N,
  });

  const article = await saveArticle({
    surveyId: null,
    eventId,
    article: written.article,
    model: written.model,
    inputTokens: written.inputTokens,
    outputTokens: written.outputTokens,
    raw: written.raw,
  });

  const { error: updErr } = await sb
    .from("events")
    .update({ status: "published", published_at: new Date().toISOString() })
    .eq("id", eventId);
  if (updErr) console.warn(`  (event not marked published: ${updErr.message})`);

  console.log(`\n  ${written.article.headline}`);
  console.log(`  ${written.article.standfirst}`);
  for (const f of written.article.cohortFindings) {
    console.log(`  • ${f.cohort}: ${f.finding}${f.n ? `  (n=${f.n})` : ""}`);
  }

  step("done");
  console.log(`  article ${article.id}`);
  console.log(`  read it at http://localhost:3000/newspaper`);
  console.log(`  WALLET SPENT: $${spent.toFixed(2)}`);
}

main().catch((err: unknown) => {
  console.error(`\nFAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
