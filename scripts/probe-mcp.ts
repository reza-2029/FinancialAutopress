import "./load-env";
import { callTool, openSession } from "../lib/flashpoint/client";

async function main() {
  const session = await openSession();
  console.log(`session: ${session.sessionId}`);

  // Cheapest tool at $0.01 — verify the whole payment path before spending
  // $0.50 on tool_survey.
  console.log(`\ncalling chat ($0.01) to verify x402...`);
  const t0 = Date.now();
  const out = await callTool(session, "chat", {
    message: "Reply with exactly: PAYMENT PATH OK",
  });
  console.log(`  ${Date.now() - t0}ms`);
  console.log(`  reply: ${out.text.slice(0, 300)}`);
}

main().catch((e) => {
  console.error(`FAILED: ${e.message}`);
  process.exit(1);
});
