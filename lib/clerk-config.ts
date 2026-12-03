/**
 * Is admin auth wired up in this environment?
 *
 * Clerk is OPTIONAL. The newspaper is a public site and has to render on a
 * deployment that has no Clerk project attached — which is exactly what broke
 * when the admin panel first landed on main: `clerkMiddleware()` throws
 * "Clerk keys are missing" on every request it matches, and the matcher covers
 * every page, so the whole site answered 500 and looked blank.
 *
 * Both keys are required: the publishable key is what the browser components
 * need, the secret key is what the server-side session lookup needs. Half a
 * pair is a misconfiguration, so treat it as "off" rather than half-booting.
 */
export function clerkConfigured(): boolean {
  return (
    !!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() &&
    !!process.env.CLERK_SECRET_KEY?.trim()
  );
}
