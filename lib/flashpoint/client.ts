import { walletAccount, walletToken } from "./auth";
import {
  buildPaymentHeader,
  selectRequirement,
  usdFromAmount,
  type Terms,
} from "./x402";

const URL = process.env.FLASHPOINT_MCP_URL ?? "https://api.flashpoint.ai/mcp";

/**
 * Minimal MCP Streamable HTTP client for Flashpoint.
 *
 * Hand-rolled rather than using the MCP SDK because we need exactly three
 * things — handshake, one tool call, and x402 payment interception — and the
 * payment wrapper has to sit on the fetch that makes the call.
 */

/**
 * Proper SSE parsing for the Streamable HTTP response.
 *
 * The stream interleaves keepalive COMMENTS — lines beginning with ":" such as
 * ": ping - 2" — every 15 seconds so proxies do not time the connection out.
 * A long tool_survey call therefore emits several pings BEFORE the payload, so
 * the body does not begin with "event:" or "data:" and anything that assumes it
 * does will try to JSON.parse a comment and fail.
 *
 * It also splits a single data payload across consecutive `data:` lines when it
 * is large, which must be concatenated before parsing.
 */
export function parseFrame(text: string): any {
  const lines = text.split(/\r?\n/);

  // Group into SSE events: blank line terminates an event, ":" lines are
  // comments, and only `data:` contributes to the payload.
  const events: string[] = [];
  let current: string[] = [];

  const flush = () => {
    if (current.length) events.push(current.join("\n"));
    current = [];
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line === "") {
      flush();
      continue;
    }
    if (line.startsWith(":")) continue; // keepalive comment
    if (line.startsWith("data:")) {
      current.push(line.slice(5).replace(/^ /, ""));
    }
    // event:, id:, retry: carry no payload for us
  }
  flush();

  // Newest first: the result frame is normally last.
  for (const payload of events.reverse()) {
    try {
      const parsed = JSON.parse(payload);
      if (parsed?.result !== undefined || parsed?.error !== undefined) return parsed;
    } catch {
      // not this one
    }
  }

  // No SSE frames at all — a plain JSON body.
  const trimmed = text.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    return JSON.parse(trimmed);
  }

  throw new Error(
    `no JSON-RPC payload found. ${events.length} SSE event(s), ` +
      `body began: ${trimmed.slice(0, 120)}`,
  );
}

export interface Session {
  token: string;
  sessionId: string;
  /** Running total of USDC spent on this session, for the UI. */
  spentUsd: number;
}

/**
 * Handshake: initialize, capture the session id, send the initialized
 * notification. Without the notification the server rejects tools/* with 400.
 */
export async function openSession(): Promise<Session> {
  const token = await walletToken();

  const headers = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    authorization: `Bearer ${token}`,
  };

  const initRes = await fetch(URL, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "bellwether-surveys", version: "0.1.0" },
      },
    }),
  });

  if (!initRes.ok) {
    throw new Error(`initialize failed: HTTP ${initRes.status} ${await initRes.text()}`);
  }

  const sessionId = initRes.headers.get("mcp-session-id");
  if (!sessionId) throw new Error("no mcp-session-id header on initialize");
  await initRes.text();

  await fetch(URL, {
    method: "POST",
    headers: { ...headers, "mcp-session-id": sessionId },
    body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
  });

  return { token, sessionId, spentUsd: 0 };
}

let nextId = 2;

/**
 * Call a Flashpoint tool. Wallet agents pay per call in USDC on Base:
 * chat $0.01, demographics $0.05, presentation $0.25, panel $0.50-0.60,
 * tool_survey $0.50. A call whose worker errors is not settled.
 */
export async function callTool(
  session: Session,
  name: string,
  args: Record<string, unknown>,
  timeoutMs = 600_000,
): Promise<{ text: string; raw: any }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const body = JSON.stringify({
    jsonrpc: "2.0",
    id: nextId++,
    method: "tools/call",
    params: { name, arguments: args },
  });

  const baseHeaders: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    authorization: `Bearer ${session.token}`,
    "mcp-session-id": session.sessionId,
  };

  try {
    let res = await session_fetch(baseHeaders, body, controller.signal);

    // x402: the first call comes back 402 with the terms. Sign the EIP-3009
    // authorization and retry. Nothing is settled on-chain unless the tool
    // itself succeeds, so a failed call is never charged.
    if (res.status === 402) {
      const terms = (await res.json()) as Terms;
      const req = selectRequirement(terms);
      const header = await buildPaymentHeader(
        walletAccount(),
        req,
        terms.x402Version ?? 2,
      );
      session.spentUsd += usdFromAmount(req);
      res = await session_fetch(
        { ...baseHeaders, "x-payment": header },
        body,
        controller.signal,
      );
    }

    const text = await res.text();
    if (!res.ok) {
      throw new Error(`${name} failed: HTTP ${res.status} ${text.slice(0, 400)}`);
    }

    const parsed = parseFrame(text);
    if (parsed.error) {
      throw new Error(`${name} error: ${JSON.stringify(parsed.error).slice(0, 400)}`);
    }

    // MCP returns content blocks; concatenate the text ones.
    const content = parsed.result?.content ?? [];
    const flat = content
      .filter((c: any) => c?.type === "text")
      .map((c: any) => c.text)
      .join("\n");

    return { text: flat || JSON.stringify(parsed.result), raw: parsed.result };
  } finally {
    clearTimeout(timer);
  }
}

async function session_fetch(
  headers: Record<string, string>,
  body: string,
  signal: AbortSignal,
): Promise<Response> {
  return fetch(URL, { method: "POST", headers, body, signal });
}
