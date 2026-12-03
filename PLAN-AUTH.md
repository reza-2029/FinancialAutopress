# Auth plan: admin-only login with Clerk

## Decisions
- **Readers need no account.** `/`, `/newspaper` and `/api/articles/list` stay public.
- **Only admins sign in.** Admin = Clerk `publicMetadata.role === "admin"` (backend-write only, so
  users cannot grant it to themselves) **or** a verified primary email listed in `ADMIN_EMAILS`.
- **First admin:** `siradukunda29@amherst.edu`, set through `ADMIN_EMAILS`. Bootstrap admins ("owners")
  can't be demoted from the UI, so the app can never be left without an admin.
- **Admins invite admins** from `/admin/team`. The invitation carries `publicMetadata.role = "admin"`,
  which Clerk copies onto the user when they accept at `/sign-up`.
- **Sign-up is invite-only** (Clerk dashboard: Restrictions -> Sign-up mode -> Restricted). Even if it
  were left open, a user without the role is turned away at `/admin`.
- **GitHub Actions keeps working**: a request carrying `Authorization: Bearer $CRON_SECRET` is
  authorised by the secret; a browser request is authorised by an admin session.

## Layout
| Piece | File |
| --- | --- |
| Admin check (Clerk + `ADMIN_EMAILS`) | `lib/admin.ts`, `lib/admin-core.ts` |
| Route guard (cron secret OR admin) | `lib/guard.ts` |
| Clerk middleware | `middleware.ts` |
| Sign-in / sign-up pages | `app/sign-in`, `app/sign-up` |
| Admin shell + gate | `app/admin/layout.tsx`, `app/newsroom/layout.tsx` |
| Overview / Surveys / Team | `app/admin/page.tsx`, `app/admin/surveys`, `app/admin/team` |
| Team API (invite, revoke, promote, demote) | `app/api/admin/team/route.ts` |

## Gated (admin or cron secret)
`pipeline/run`, `triggers/simulate`, `survey/send`, `survey/results`, `articles/generate`,
`pipeline/state`, `survey/list`, `triggers/status`, `/admin/*`, `/newsroom`.
`cron/poll` and `cron/nightly` stay secret-only.

## One-time setup (Clerk dashboard + env)
1. Create a Clerk app; enable **Email + Password** with email verification.
2. Put the keys in `.env.local` and Vercel: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`.
3. Set `ADMIN_EMAILS=siradukunda29@amherst.edu`.
4. Create the first account: either leave sign-up Public, sign up once as that email, then switch to
   Restricted; or use Dashboard -> Users -> Create user.
5. Switch sign-up mode to **Restricted**.
