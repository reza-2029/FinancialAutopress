import { describe, expect, it } from "vitest";
import { extractIds, findSurveyUrl } from "../lib/flashpoint/surveys";

// The real shape tool_survey returned, trimmed. Note that conversation_id
// appears BEFORE survey_id — which is exactly what broke the naive version.
const REAL = JSON.stringify({
  conversation_id: "01a239bb-b740-7a02-9452-9c24fb332692",
  task_id: "01a239bb-b740-7a02-9452-9c34018eabcf",
  status: "completed",
  result: {
    conversation_id: "01a239bb-b740-7a02-9452-9c24fb332692",
    survey_id: "f9c1b5a0-a610-438c-8fcd-6012babca84b",
    final_text: "**Survey ID:** `f9c1b5a0-a610-438c-8fcd-6012babca84b`",
  },
});

describe("extractIds", () => {
  it("takes survey_id from the named field, not the first UUID it sees", () => {
    const { conversationId, surveyId } = extractIds(REAL);
    expect(surveyId).toBe("f9c1b5a0-a610-438c-8fcd-6012babca84b");
    expect(conversationId).toBe("01a239bb-b740-7a02-9452-9c24fb332692");
    expect(surveyId).not.toBe(conversationId);
  });

  it("falls back to the labelled id in prose when the payload is not JSON", () => {
    const prose =
      "Done. Conversation id 11111111-1111-1111-1111-111111111111.\n" +
      "**Survey ID:** `f9c1b5a0-a610-438c-8fcd-6012babca84b`";
    const { conversationId, surveyId } = extractIds(prose);
    expect(surveyId).toBe("f9c1b5a0-a610-438c-8fcd-6012babca84b");
    expect(conversationId).toBe("11111111-1111-1111-1111-111111111111");
  });

  it("returns nulls rather than a wrong guess", () => {
    expect(extractIds("no ids here")).toEqual({
      conversationId: null,
      surveyId: null,
    });
  });
});

describe("findSurveyUrl", () => {
  it("finds the public link and stops at markdown punctuation", () => {
    expect(
      findSurveyUrl("Live at https://flashpointopinions.com/abc-123 now."),
    ).toBe("https://flashpointopinions.com/abc-123");
    expect(
      findSurveyUrl("[take it](https://flashpointopinions.com/xyz)"),
    ).toBe("https://flashpointopinions.com/xyz");
  });

  it("returns null when there is no link", () => {
    expect(findSurveyUrl("draft, not published")).toBe(null);
  });
});

describe("findSurveyUrl, against the replies that broke it", () => {
  it("stops at an escaped newline followed by markdown", () => {
    // Verbatim shape from the pipeline run: the URL was stored with
    // "\\n\\n**Status:**" glued to the end.
    const reply =
      "**Public URL:** https://flashpointopinions.com/bc7a72b8-ad75-4e3f-8eb2-ceae4089827a" +
      String.raw`\n\n**Status:** Live`;
    expect(findSurveyUrl(reply)).toBe(
      "https://flashpointopinions.com/bc7a72b8-ad75-4e3f-8eb2-ceae4089827a",
    );
  });

  it("drops trailing sentence punctuation", () => {
    expect(findSurveyUrl("Live at https://flashpointopinions.com/abc-123.")).toBe(
      "https://flashpointopinions.com/abc-123",
    );
  });

  it("still handles a markdown link and a bare URL", () => {
    expect(findSurveyUrl("[take it](https://flashpointopinions.com/xyz)")).toBe(
      "https://flashpointopinions.com/xyz",
    );
    expect(findSurveyUrl("https://flashpointopinions.com/plain")).toBe(
      "https://flashpointopinions.com/plain",
    );
  });
});
