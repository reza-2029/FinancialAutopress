/** Pure helpers for the admin check, kept apart from Clerk so they are testable. */

export function bootstrapEmails(env: string | undefined = process.env.ADMIN_EMAILS): string[] {
  return (env ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/** Owners come from ADMIN_EMAILS and cannot be demoted from the UI. */
export function isBootstrapEmail(email: string | null | undefined, list = bootstrapEmails()): boolean {
  return !!email && list.includes(email.trim().toLowerCase());
}

export function hasAdminRole(publicMetadata: unknown): boolean {
  return (
    typeof publicMetadata === "object" &&
    publicMetadata !== null &&
    (publicMetadata as { role?: unknown }).role === "admin"
  );
}
