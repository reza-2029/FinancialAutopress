import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * A single-account sign-in for the survey analytics page.
 *
 * Deliberately NOT Clerk. The newspaper already carries a Clerk admin panel,
 * but that needs a Clerk project, keys in every environment, and a user
 * invited into it. For one person reading one page, a signed cookie is the
 * whole requirement — and it keeps working on a deployment with no Clerk keys,
 * which is the state this project has been in more than once.
 *
 * The credentials live in the environment, never in the repository: a password
 * committed to git stays in the history after it is changed, and this repo is
 * public.
 */

const COOKIE = "fa_analytics";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export function adminEmail(): string {
  return (process.env.ANALYTICS_ADMIN_EMAIL ?? "").trim().toLowerCase();
}

function adminPassword(): string {
  return process.env.ANALYTICS_ADMIN_PASSWORD ?? "";
}

/**
 * Both must be set. Half a pair is a misconfiguration, and treating it as
 * "off" is safer than booting an account whose password is the empty string.
 */
export function analyticsAuthConfigured(): boolean {
  return adminEmail().length > 0 && adminPassword().length > 0;
}

/**
 * The key the session cookie is signed with. A dedicated secret is better, but
 * falling back to the password keeps setup to two variables — and the password
 * is already a secret of equal standing, so this does not weaken anything.
 * Rotating the password invalidates every existing session, which is correct.
 */
function signingKey(): string {
  return process.env.ANALYTICS_SESSION_SECRET?.trim() || adminPassword();
}

/** Constant-time compare that does not leak length through an early return. */
function sameSecret(a: string, b: string): boolean {
  const ha = createHmac("sha256", "compare").update(a).digest();
  const hb = createHmac("sha256", "compare").update(b).digest();
  return timingSafeEqual(ha, hb);
}

function sign(payload: string): string {
  return createHmac("sha256", signingKey()).update(payload).digest("hex");
}

/**
 * Checks the credentials. Returns the cookie value to set, or null.
 *
 * The cookie carries an expiry inside the signed payload rather than trusting
 * the browser's own cookie lifetime, which the client controls.
 */
export function signIn(email: string, password: string): string | null {
  if (!analyticsAuthConfigured()) return null;

  const emailOk = sameSecret(email.trim().toLowerCase(), adminEmail());
  const passwordOk = sameSecret(password, adminPassword());
  // Both are evaluated before the decision, so a wrong email and a wrong
  // password cost the same time.
  if (!emailOk || !passwordOk) return null;

  const expires = Date.now() + MAX_AGE_SECONDS * 1000;
  const payload = `${adminEmail()}:${expires}`;
  return `${payload}:${sign(payload)}`;
}

/** The signed-in admin's email, or null. */
export async function currentAnalyticsAdmin(): Promise<string | null> {
  if (!analyticsAuthConfigured()) return null;

  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;

  const at = raw.lastIndexOf(":");
  if (at < 0) return null;
  const payload = raw.slice(0, at);
  const signature = raw.slice(at + 1);

  if (!sameSecret(signature, sign(payload))) return null;

  const [email, expires] = payload.split(":");
  if (!email || !expires) return null;
  if (Number(expires) < Date.now()) return null;
  // The account could have been changed since the cookie was issued.
  if (email !== adminEmail()) return null;

  return email;
}

export const sessionCookie = {
  name: COOKIE,
  maxAge: MAX_AGE_SECONDS,
  options: {
    httpOnly: true,
    sameSite: "lax" as const,
    // Vercel is HTTPS; localhost is not, and a secure cookie there never sets.
    secure: process.env.NODE_ENV === "production",
    path: "/",
  },
};
