import { beforeEach, describe, expect, it, vi } from "vitest";
import { bootstrapEmails, hasAdminRole, isBootstrapEmail } from "../lib/admin-core";

const getAdmin = vi.fn();
vi.mock("../lib/admin", () => ({ getAdmin: () => getAdmin() }));

import { guard } from "../lib/guard";

const req = (headers: Record<string, string> = {}) => new Request("http://x/api", { headers });

describe("admin identity", () => {
  it("parses ADMIN_EMAILS case-insensitively", () => {
    expect(bootstrapEmails(" A@x.edu , b@x.edu,,")).toEqual(["a@x.edu", "b@x.edu"]);
    expect(isBootstrapEmail("SIRADUKUNDA29@amherst.edu", ["siradukunda29@amherst.edu"])).toBe(true);
    expect(isBootstrapEmail("evil@x.edu", ["siradukunda29@amherst.edu"])).toBe(false);
    expect(isBootstrapEmail(null, ["a@x.edu"])).toBe(false);
  });

  it("only the exact admin role counts", () => {
    expect(hasAdminRole({ role: "admin" })).toBe(true);
    expect(hasAdminRole({ role: "editor" })).toBe(false);
    expect(hasAdminRole(null)).toBe(false);
    expect(hasAdminRole(undefined)).toBe(false);
  });
});

describe("guard", () => {
  beforeEach(() => {
    process.env.CRON_SECRET = "s3cret";
    getAdmin.mockReset();
  });

  it("rejects an anonymous request", async () => {
    getAdmin.mockResolvedValue(null);
    expect(await guard(req())).toMatchObject({ ok: false, status: 401 });
  });

  it("lets a signed-in admin through", async () => {
    getAdmin.mockResolvedValue({ userId: "u", email: "a@x.edu", owner: false });
    expect(await guard(req())).toEqual({ ok: true });
  });

  it("accepts the cron secret", async () => {
    expect(await guard(req({ authorization: "Bearer s3cret" }))).toEqual({ ok: true });
  });

  it("judges a bearer request on the token alone, even for an admin", async () => {
    getAdmin.mockResolvedValue({ userId: "u", email: "a@x.edu", owner: true });
    expect(await guard(req({ authorization: "Bearer wrong" }))).toMatchObject({ ok: false, status: 401 });
    expect(getAdmin).not.toHaveBeenCalled();
  });
});
