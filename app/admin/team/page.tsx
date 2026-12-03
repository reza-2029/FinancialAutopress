"use client";

import { useEffect, useState } from "react";

interface Member {
  id: string;
  email: string | null;
  name: string | null;
  createdAt: number;
  lastSignInAt: number | null;
  admin: boolean;
  owner: boolean;
}
interface Invite {
  id: string;
  email: string;
  createdAt: number;
}

const box: React.CSSProperties = {
  border: "1px solid var(--line)",
  borderRadius: 8,
  padding: ".75rem 1rem",
  background: "var(--panel)",
  display: "flex",
  gap: ".75rem",
  alignItems: "center",
  marginBottom: ".5rem",
  flexWrap: "wrap",
};

export default function Team() {
  const [users, setUsers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);

  async function load() {
    const res = await fetch("/api/admin/team");
    const j = await res.json();
    if (!res.ok) return setMsg({ text: j.error ?? "failed to load", bad: true });
    setUsers(j.users);
    setInvites(j.invitations);
  }
  useEffect(() => {
    load();
  }, []);

  async function act(payload: Record<string, string>, ok: string) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/team", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "request failed");
      setMsg({ text: ok });
      if (payload.action === "invite") setEmail("");
      await load();
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : String(e), bad: true });
    } finally {
      setBusy(false);
    }
  }

  const admins = users.filter((u) => u.admin);
  const others = users.filter((u) => !u.admin);

  return (
    <main>
      <h1>Team</h1>
      <p style={{ color: "var(--muted)" }}>
        Admins can run the newsroom, spend from the wallet, read survey results and invite other admins.
        Readers never need an account.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          act({ action: "invite", email }, `Invitation sent to ${email}`);
        }}
        style={{ display: "flex", gap: ".5rem", margin: "1.25rem 0", flexWrap: "wrap" }}
      >
        <input
          type="email"
          required
          placeholder="new.admin@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          style={{ flex: 1, minWidth: 220 }}
        />
        <button disabled={busy}>Invite as admin</button>
      </form>
      {msg && <p style={{ color: msg.bad ? "var(--danger)" : "var(--accent)" }}>{msg.text}</p>}

      <h2>Admins</h2>
      {admins.map((u) => (
        <div key={u.id} style={box}>
          <strong>{u.email ?? u.id}</strong>
          {u.name && <span style={{ color: "var(--muted)" }}>{u.name}</span>}
          {u.owner && <span style={{ color: "var(--muted)", fontSize: ".8rem" }}>owner</span>}
          <span style={{ flex: 1 }} />
          {!u.owner && (
            <button disabled={busy} onClick={() => act({ action: "demote", userId: u.id }, "Admin access removed")}>
              Remove admin
            </button>
          )}
        </div>
      ))}

      {invites.length > 0 && (
        <>
          <h2>Pending invitations</h2>
          {invites.map((i) => (
            <div key={i.id} style={box}>
              <strong>{i.email}</strong>
              <span style={{ color: "var(--muted)", fontSize: ".8rem" }}>
                invited {new Date(i.createdAt).toLocaleDateString()}
              </span>
              <span style={{ flex: 1 }} />
              <button disabled={busy} onClick={() => act({ action: "revoke", invitationId: i.id }, "Invitation revoked")}>
                Revoke
              </button>
            </div>
          ))}
        </>
      )}

      {others.length > 0 && (
        <>
          <h2>Other accounts</h2>
          {others.map((u) => (
            <div key={u.id} style={box}>
              <strong>{u.email ?? u.id}</strong>
              <span style={{ flex: 1 }} />
              <button disabled={busy} onClick={() => act({ action: "promote", userId: u.id }, "Promoted to admin")}>
                Make admin
              </button>
            </div>
          ))}
        </>
      )}
    </main>
  );
}
