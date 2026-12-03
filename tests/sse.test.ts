import { describe, expect, it } from "vitest";
import { parseFrame } from "../lib/flashpoint/client";

const RESULT = { jsonrpc: "2.0", id: 2, result: { content: [{ type: "text", text: "ok" }] } };

describe("parseFrame", () => {
  it("survives keepalive comments arriving before the payload", () => {
    // This is the exact shape that produced
    // "Unexpected token ':', \": ping - 2\"... is not valid JSON"
    const body =
      ": ping - 1\n\n: ping - 2\n\nevent: message\ndata: " +
      JSON.stringify(RESULT) +
      "\n\n";
    expect(parseFrame(body).result.content[0].text).toBe("ok");
  });

  it("joins consecutive data: lines, per the SSE spec", () => {
    // SSE concatenates multiple data lines with \n. JSON treats that as
    // whitespace BETWEEN tokens, so a server splitting on a token boundary
    // reassembles correctly.
    const body =
      'event: message\n' +
      'data: {"jsonrpc":"2.0","id":2,\n' +
      'data: "result":{"content":[{"type":"text","text":"ok"}]}}\n\n';
    expect(parseFrame(body).result.content[0].text).toBe("ok");
  });

  it("picks the result frame when progress notifications precede it", () => {
    const progress = { jsonrpc: "2.0", method: "notifications/progress", params: { progress: 1 } };
    const body =
      `event: message\ndata: ${JSON.stringify(progress)}\n\n` +
      `: ping - 3\n\n` +
      `event: message\ndata: ${JSON.stringify(RESULT)}\n\n`;
    expect(parseFrame(body).result).toBeDefined();
  });

  it("still parses a plain JSON body with no SSE framing", () => {
    expect(parseFrame(JSON.stringify(RESULT)).result).toBeDefined();
  });

  it("reports what it saw instead of throwing a bare JSON error", () => {
    expect(() => parseFrame(": ping - 1\n\n: ping - 2\n\n")).toThrow(/no JSON-RPC payload/);
  });
});
