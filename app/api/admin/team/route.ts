import { clerkClient } from "@clerk/nextjs/server";
import { getAdmin } from "@/lib/admin";
import { hasAdminRole, isBootstrapEmail } from "@/lib/admin-core";

export const dynamic = "force-dynamic";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Where an invitation link should land, or undefined when that would be localhost. */
function inviteRedirect(req: Request): string | undefined {
  const base = (process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin).replace(/\/$/, "");
  const host = new URL(base).hostname;
  return host === "localhost" || host === "127.0.0.1" ? undefined : `${base}/sign-up`;
}

/** Team management. Admin session only: the cron secret must not manage people. */
async function admin() {
  return getAdmin();
}

export async function GET() {
  if (!(await admin())) return Response.json({ error: "admin sign-in required" }, { status: 401 });

  const client = await clerkClient();
  const [users, invites] = await Promise.all([
    client.users.getUserList({ limit: 100, orderBy: "-created_at" }),
    client.invitations.getInvitationList({ status: "pending", limit: 100 }),
  ]);

  return Response.json({
    users: users.data.map((u) => {
      const email = u.primaryEmailAddress?.emailAddress ?? null;
      return {
        id: u.id,
        email,
        name: [u.firstName, u.lastName].filter(Boolean).join(" ") || null,
        createdAt: u.createdAt,
        lastSignInAt: u.lastSignInAt,
        admin: hasAdminRole(u.publicMetadata) || isBootstrapEmail(email),
        owner: isBootstrapEmail(email),
      };
    }),
    invitations: invites.data.map((i) => ({
      id: i.id,
      email: i.emailAddress,
      createdAt: i.createdAt,
    })),
  });
}

export async function POST(req: Request) {
  const me = await admin();
  if (!me) return Response.json({ error: "admin sign-in required" }, { status: 401 });

  let body: { action?: string; email?: string; userId?: string; invitationId?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "body must be JSON" }, { status: 400 });
  }

  const client = await clerkClient();

  try {
    switch (body.action) {
      case "invite": {
        const email = (body.email ?? "").trim().toLowerCase();
        if (!EMAIL.test(email)) return Response.json({ error: "enter a valid email" }, { status: 400 });
        const invitation = await client.invitations.createInvitation({
          emailAddress: email,
          // On localhost the link would only open on this machine, so leave it
          // out and let Clerk send the invitee to its hosted sign-up page.
          ...(inviteRedirect(req) ? { redirectUrl: inviteRedirect(req) } : {}),
          // Copied onto the user's publicMetadata when they accept.
          publicMetadata: { role: "admin" },
          ignoreExisting: true,
        });
        return Response.json({ ok: true, invitation: { id: invitation.id, email } });
      }

      case "revoke": {
        if (!body.invitationId) return Response.json({ error: "invitationId required" }, { status: 400 });
        await client.invitations.revokeInvitation(body.invitationId);
        return Response.json({ ok: true });
      }

      case "promote":
      case "demote": {
        if (!body.userId) return Response.json({ error: "userId required" }, { status: 400 });
        if (body.action === "demote") {
          if (body.userId === me.userId) {
            return Response.json({ error: "you can't remove your own admin access" }, { status: 400 });
          }
          const target = await client.users.getUser(body.userId);
          if (isBootstrapEmail(target.primaryEmailAddress?.emailAddress)) {
            return Response.json({ error: "owners are set by ADMIN_EMAILS and can't be demoted here" }, { status: 400 });
          }
        }
        await client.users.updateUserMetadata(body.userId, {
          publicMetadata: { role: body.action === "promote" ? "admin" : null },
        });
        return Response.json({ ok: true });
      }

      default:
        return Response.json({ error: "unknown action" }, { status: 400 });
    }
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
