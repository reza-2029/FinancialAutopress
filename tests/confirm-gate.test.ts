import { describe, expect, it } from "vitest";
import {
  asksForConfirmation,
  looksPublished,
  looksSent,
} from "../lib/flashpoint/surveys";

// Verbatim from the agent. It announces the intention AND asks for the
// go-ahead in the same reply — the false positive that stopped the loop.
const PUBLISHED_BUT_NOT_SENT =
  "Survey is live. Now composing the invitation and creating the email list " +
  "simultaneously.Survey is published and live. The email send needs one final " +
  "confirmation — here's exactly what will happen:\n\n- **3 invitations** will " +
  "be sent to: a@x.edu, b@x.edu, c@x.edu\n- Each gets a **unique, personally " +
  'tracked survey link**\n\nPlease reply **"confirm"** to send.';

const GATE_BEFORE_PUBLISH =
  "I need your explicit confirmation before publishing, as it's an " +
  'irreversible action. Please reply **"confirm"** to publish and proceed.';

describe("the confirm gate", () => {
  it("does not mistake 'will be sent' for 'was sent'", () => {
    expect(looksSent(PUBLISHED_BUT_NOT_SENT)).toBe(false);
  });

  it("recognises it is still being asked", () => {
    expect(asksForConfirmation(PUBLISHED_BUT_NOT_SENT)).toBe(true);
    expect(asksForConfirmation(GATE_BEFORE_PUBLISH)).toBe(true);
  });

  it("still notices the survey went live", () => {
    expect(looksPublished(PUBLISHED_BUT_NOT_SENT)).toBe(true);
    expect(looksPublished(GATE_BEFORE_PUBLISH)).toBe(false);
  });

  it("accepts a genuine send in past or perfect tense", () => {
    for (const s of [
      "The invitations have been sent to all 3 recipients.",
      "Done — 3 invitations were sent.",
      "Successfully sent 3 invitations.",
      "Invitations sent. Each recipient has a unique link.",
    ]) {
      expect(looksSent(s), s).toBe(true);
      expect(asksForConfirmation(s), s).toBe(false);
    }
  });

  it("asking always outranks an apparent success in the same reply", () => {
    const both =
      "The invitations have been sent... actually, please reply confirm to send.";
    expect(asksForConfirmation(both)).toBe(true);
  });
});
