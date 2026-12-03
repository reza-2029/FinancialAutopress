import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import {
  analyticsAuthConfigured,
  currentAnalyticsAdmin,
  sessionCookie,
  signIn,
} from "@/lib/analytics-auth";

export const dynamic = "force-dynamic";

const CSS = `
  .signin { max-width: 1180px; margin: 0 auto; padding: 4.5rem 1.5rem; }
  .signin-card { background: var(--panel); border: 1px solid var(--line); border-radius: 3px; margin: 0 auto; max-width: 420px; padding: 2.2rem; }
  .signin-card h1 { color: var(--navy); font: 700 1.9rem/1.1 Georgia, 'Times New Roman', serif; letter-spacing: -.03em; margin: 0 0 .4rem; }
  .signin-kicker { color: var(--accent); font-size: .68rem; font-weight: 700; letter-spacing: .2em; margin: 0 0 1.6rem; text-transform: uppercase; }
  .signin label { color: var(--muted); display: block; font-size: .68rem; font-weight: 700; letter-spacing: .12em; margin-bottom: .4rem; text-transform: uppercase; }
  .signin input { background: var(--bg); border: 1px solid var(--line); border-radius: 2px; color: var(--fg); font-family: inherit; font-size: .95rem; margin-bottom: 1.1rem; padding: .65rem .75rem; width: 100%; }
  .signin input:focus { border-color: var(--navy); outline: none; }
  .signin button { background: var(--navy); border: 0; border-radius: 2px; color: #f7f3eb; cursor: pointer; font-family: inherit; font-size: .72rem; font-weight: 700; letter-spacing: .14em; padding: .75rem 1rem; text-transform: uppercase; width: 100%; }
  .signin button:hover { background: #1d394f; }
  .signin-error { border-left: 3px solid var(--danger); color: var(--danger); font-size: .85rem; margin-bottom: 1.2rem; padding-left: .7rem; }
  .signin-note { color: var(--muted); font-size: .78rem; line-height: 1.5; margin: 1.4rem 0 0; }
`;

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { error, next } = await searchParams;

  // Already signed in: nothing to do here.
  if (await currentAnalyticsAdmin()) redirect(next || "/analytics");

  const configured = analyticsAuthConfigured();

  async function attempt(formData: FormData) {
    "use server";
    const email = String(formData.get("email") ?? "");
    const password = String(formData.get("password") ?? "");
    const target = String(formData.get("next") ?? "") || "/analytics";

    const session = signIn(email, password);
    if (!session) {
      // One message for both cases: saying which half was wrong tells an
      // attacker whether the email is the right one.
      redirect(`/analytics/sign-in?error=1&next=${encodeURIComponent(target)}`);
    }

    (await cookies()).set(sessionCookie.name, session, {
      ...sessionCookie.options,
      maxAge: sessionCookie.maxAge,
    });
    redirect(target);
  }

  return (
    <main className="signin">
      <style>{CSS}</style>
      <div className="signin-card">
        <p className="signin-kicker">Staff only</p>
        <h1>Survey analytics</h1>

        {error && <p className="signin-error">That email and password did not match.</p>}

        {configured ? (
          <form action={attempt}>
            <input type="hidden" name="next" value={next ?? "/analytics"} />

            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" autoComplete="username" required />

            <label htmlFor="password">Password</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />

            <button type="submit">Sign in</button>
          </form>
        ) : (
          <p className="signin-error">
            Sign-in is not configured in this environment. Set{" "}
            <code>ANALYTICS_ADMIN_EMAIL</code> and <code>ANALYTICS_ADMIN_PASSWORD</code>.
          </p>
        )}

        <p className="signin-note">
          The newspaper itself is public. This page guards the survey analytics only.
        </p>
      </div>
    </main>
  );
}
