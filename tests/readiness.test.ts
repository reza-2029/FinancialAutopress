import { describe, expect, it } from "vitest";
import { noResponsesYet, responseCount } from "../lib/newsroom/readiness";

describe("noResponsesYet", () => {
  it("recognises the real empty-survey reply verbatim", () => {
    // Exactly what the agent returned for an unfielded survey.
    expect(
      noResponsesYet(
        "No responses have been collected yet. The survey is still a draft and has " +
          "not been distributed, so the total response count is **0** and there is no " +
          "answer distribution to report.",
      ),
    ).toBe(true);
  });

  it("does not fire on a reply that reports actual responses", () => {
    // The real populated reply. A false positive here would stall a story
    // whose answers are already in.
    expect(
      noResponsesYet(
        "**4 responses collected so far — 3 completes, 1 disqualified at the " +
          "screener.** Median completion time: ~50 seconds.",
      ),
    ).toBe(false);
  });

  it("is not fooled by the phrase appearing about one question", () => {
    expect(
      noResponsesYet('(No open-text "Other" responses were submitted.) 3 completes.'),
    ).toBe(false);
  });

  it("catches the other ways of saying nothing arrived", () => {
    for (const s of [
      "0 responses so far.",
      "Zero responses to date.",
      "None collected yet.",
      "No one has responded yet.",
    ]) {
      expect(noResponsesYet(s), s).toBe(true);
    }
  });
});

describe("responseCount", () => {
  it("reads the count from the real reply", () => {
    expect(
      responseCount("**4 responses collected so far — 3 completes, 1 disqualified**"),
    ).toBe(4);
  });

  it("returns null rather than guessing", () => {
    expect(responseCount("Some responses are in.")).toBe(null);
  });
});
