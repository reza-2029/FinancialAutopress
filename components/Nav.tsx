import Link from "next/link";
import { currentAnalyticsAdmin } from "@/lib/analytics-auth";

/**
 * The masthead bar.
 *
 * Deliberately no Clerk. The admin control here is the survey-analytics
 * sign-in — one signed cookie, no third-party keys, works on any deployment.
 * The Clerk-based /admin pages still exist and are still reachable by URL,
 * but they are not advertised here: two competing sign-in buttons in one bar
 * is worse than none.
 */
export default async function Nav() {
  const analyticsAdmin = await currentAnalyticsAdmin();

  return (
    <nav className="site-nav" aria-label="Primary navigation">
      <div className="nav-inner">
        <Link href="/newspaper" className="wordmark">
          <span className="wordmark-mark">FA</span>
          <span>Financial Autopress</span>
        </Link>

        <div className="nav-meta">
          <span>Autonomous market intelligence</span>
          <Link
            href={analyticsAdmin ? "/analytics" : "/analytics/sign-in"}
            className="nav-admin"
          >
            {analyticsAdmin ? "Analytics" : "Admin log in"}
          </Link>
        </div>
      </div>
    </nav>
  );
}
