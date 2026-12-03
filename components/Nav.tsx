import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { getAdmin, isSignedIn } from "@/lib/admin";
import { clerkConfigured } from "@/lib/clerk-config";

export default async function Nav() {
  // Without Clerk there is no session to look up and no <UserButton/> that can
  // mount, so skip both rather than render an auth control that would throw.
  const auth = clerkConfigured();
  const admin = auth ? await getAdmin() : null;
  const signedIn = admin ? true : auth ? await isSignedIn() : false;

  return (
    <nav className="site-nav" aria-label="Primary navigation">
      <div className="nav-inner">
        <Link href="/newspaper" className="wordmark">
          <span className="wordmark-mark">FA</span>
          <span>Financial Autopress</span>
        </Link>

        <div className="nav-meta">
          <span>Independent market intelligence</span>
          <Link href="/newspaper" className="edition-link">
            Today&apos;s edition <span aria-hidden="true">↗</span>
          </Link>

          {/* The admin controls live in the masthead rather than a second bar:
              they are staff furniture, not part of the paper. */}
          {admin && (
            <Link href="/admin" className="nav-admin">
              Admin
            </Link>
          )}
          {signedIn ? (
            <UserButton />
          ) : (
            auth && (
              <Link href="/sign-in" className="nav-admin">
                Admin sign in
              </Link>
            )
          )}
        </div>
      </div>
    </nav>
  );
}
