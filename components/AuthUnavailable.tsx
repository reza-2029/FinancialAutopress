import Link from "next/link";

/**
 * Shown instead of a Clerk form when the deployment has no Clerk keys. The
 * public newspaper still works; only the admin side is unavailable, and saying
 * so beats a 500 that reads as "the whole site is down".
 */
export default function AuthUnavailable({ action }: { action: string }) {
  return (
    <main>
      <h1>{action} is unavailable</h1>
      <p>
        This deployment has no Clerk project attached, so there is no admin
        session to sign into. Set <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code>{" "}
        and <code>CLERK_SECRET_KEY</code> in the environment and redeploy to turn
        the admin panel on.
      </p>
      <p>
        <Link href="/newspaper">← Back to the newspaper</Link>
      </p>
    </main>
  );
}
