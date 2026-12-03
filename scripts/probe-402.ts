import "./load-env";
import { walletToken } from "../lib/flashpoint/auth";

const URL = process.env.FLASHPOINT_MCP_URL ?? "https://api.flashpoint.ai/mcp";

async function main() {
  const token = await walletToken();
  const headers = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    authorization: `Bearer ${token}`,
  };

  const init = await fetch(URL, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "p", version: "0" } },
    }),
  });
  const sid = init.headers.get("mcp-session-id")!;
  await init.text();
  await fetch(URL, {
    method: "POST",
    headers: { ...headers, "mcp-session-id": sid },
    body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
  });

  // No X-PAYMENT -> expect 402 with the terms. Not charged.
  const res = await fetch(URL, {
    method: "POST",
    headers: { ...headers, "mcp-session-id": sid },
    body: JSON.stringify({
      jsonrpc: "2.0", id: 2, method: "tools/call",
      params: { name: "chat", arguments: { message: "hi" } },
    }),
  });

  console.log(`HTTP ${res.status}`);
  const text = await res.text();
  try {
    console.log(JSON.stringify(JSON.parse(text), null, 2).slice(0, 2000));
  } catch {
    console.log(text.slice(0, 2000));
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
