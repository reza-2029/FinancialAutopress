import { auth, currentUser } from "@clerk/nextjs/server";
import { hasAdminRole, isBootstrapEmail } from "@/lib/admin-core";

export interface Admin {
  userId: string;
  email: string | null;
  /** Listed in ADMIN_EMAILS: can't be demoted from the UI. */
  owner: boolean;
}

/**
 * The signed-in admin, or null.
 *
 * Admin means publicMetadata.role === "admin" (writable only from the backend)
 * or a VERIFIED primary email in ADMIN_EMAILS. An unverified email never counts,
 * otherwise anyone could sign up with the owner's address.
 */
export async function getAdmin(): Promise<Admin | null> {
  try {
    const { isAuthenticated, userId } = await auth();
    if (!isAuthenticated || !userId) return null;

    const user = await currentUser();
    if (!user) return null;

    const primary = user.primaryEmailAddress;
    const email = primary?.emailAddress ?? null;
    const verified = primary?.verification?.status === "verified";
    const owner = verified && isBootstrapEmail(email);

    if (owner || hasAdminRole(user.publicMetadata)) {
      return { userId, email, owner };
    }
    return null;
  } catch {
    // Clerk misconfigured or middleware not run: fail closed.
    return null;
  }
}

export async function isSignedIn(): Promise<boolean> {
  try {
    const { isAuthenticated } = await auth();
    return !!isAuthenticated;
  } catch {
    return false;
  }
}
