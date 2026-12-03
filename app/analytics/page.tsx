import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { currentAnalyticsAdmin, sessionCookie } from "@/lib/analytics-auth";

// Never prerender: what this page shows depends entirely on the request's
// session cookie.
export const dynamic = "force-dynamic";

const CSS = `
  .analytics { max-width: 1180px; margin: 0 auto; padding: 3.5rem 1.5rem; }
  .analytics-head { align-items: baseline; border-bottom: 1px solid var(--fg); display: flex; flex-wrap: wrap; gap: 1rem; justify-content: space-between; padding-bottom: 1.2rem; }
  .analytics-head h1 { color: var(--navy); font: 700 clamp(2rem, 4vw, 3rem)/1 Georgia, 'Times New Roman', serif; letter-spacing: -.04em; margin: 0; }
  .analytics-kicker { color: var(--accent); font-size: .68rem; font-weight: 700; letter-spacing: .2em; margin: 0 0 .5rem; text-transform: uppercase; }
  .analytics-who { color: var(--muted); font-size: .7rem; letter-spacing: .08em; text-transform: uppercase; }
  .analytics-who form { display: inline; }
  .signout { background: none; border: 0; color: var(--accent); cursor: pointer; font: inherit; font-size: .7rem; font-weight: 700; letter-spacing: .08em; padding: 0 0 0 .8rem; text-transform: uppercase; }
  .signout:hover { text-decoration: underline; }
  .placeholder { background: var(--panel); border: 1px solid var(--line); border-radius: 3px; color: var(--muted); margin-top: 2.5rem; padding: 3.5rem 2rem; text-align: center; }
  .placeholder p { margin: 0; }
`;

export default async function AnalyticsPage() {
  const admin = await currentAnalyticsAdmin();
  // The gate. Checked here rather than in middleware so it cannot be bypassed
  // by a matcher change, and so it works with Clerk's middleware untouched.
  if (!admin) redirect("/analytics/sign-in?next=%2Fanalytics");

  async function signOut() {
    "use server";
    (await cookies()).delete(sessionCookie.name);
    redirect("/newspaper");
  }

  return (
    <main className="analytics">
      <style>{CSS}</style>

      <div className="analytics-head">
        <div>
          <p className="analytics-kicker">Staff only</p>
          <h1>Survey analytics</h1>
        </div>
        <span className="analytics-who">
          {admin}
          <form action={signOut}>
            <button type="submit" className="signout">
              Sign out
            </button>
          </form>
        </span>
      </div>

      <div className="placeholder">
        <p>Nothing here yet.</p>
      </div>
    </main>
  );
}
