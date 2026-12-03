import { describe, it, expect, afterEach } from "vitest";
import { clerkConfigured } from "@/lib/clerk-config";

const PUB = "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY";
const SEC = "CLERK_SECRET_KEY";
const saved = { [PUB]: process.env[PUB], [SEC]: process.env[SEC] };

function set(pub?: string, sec?: string) {
  pub === undefined ? delete process.env[PUB] : (process.env[PUB] = pub);
  sec === undefined ? delete process.env[SEC] : (process.env[SEC] = sec);
}

afterEach(() => set(saved[PUB], saved[SEC]));

describe("clerkConfigured", () => {
  it("is off when neither key is set", () => {
    set(undefined, undefined);
    expect(clerkConfigured()).toBe(false);
  });

  it("is off with only half a pair", () => {
    set("pk_test_x", undefined);
    expect(clerkConfigured()).toBe(false);
    set(undefined, "sk_test_x");
    expect(clerkConfigured()).toBe(false);
  });

  it("treats blank values as unset — Vercel stores an empty var as ''", () => {
    set("   ", "");
    expect(clerkConfigured()).toBe(false);
  });

  it("is on with both keys", () => {
    set("pk_test_x", "sk_test_x");
    expect(clerkConfigured()).toBe(true);
  });
});
