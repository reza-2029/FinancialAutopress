import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { clerkConfigured } from "@/lib/clerk-config";

/**
 * Makes the Clerk session available to pages and route handlers. It is NOT the
 * security boundary: every admin page and API route checks for itself (see
 * lib/admin.ts and lib/guard.ts).
 *
 * When Clerk isn't configured this is a pass-through. `clerkMiddleware()`
 * throws on a missing publishable key, and because the matcher below covers
 * every page, that single throw turned the entire public site into a 500.
 * Admin sign-in is unavailable without keys; the newspaper is not.
 */
export default clerkConfigured()
  ? clerkMiddleware()
  : () => NextResponse.next();

export const config = {
  matcher: [
    {
      // Skip Next internals and static files. Requests that carry an
      // Authorization header are the cron jobs; they never use a Clerk session.
      source: "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
      missing: [{ type: "header", key: "authorization" }],
    },
    {
      source: "/(api|trpc)(.*)",
      missing: [{ type: "header", key: "authorization" }],
    },
  ],
};
