import Link from "next/link";
import AdminGate from "@/components/AdminGate";

// Never prerender: the gate below depends on the request's session, and on a
// build without Clerk keys it would bake "admin auth unavailable" into a
// static page that survives the keys being added later.
export const dynamic = "force-dynamic";

const sub: React.CSSProperties = { textDecoration: "none", color: "var(--fg)", padding: ".25rem .6rem" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <AdminGate returnTo="/admin">
      <div style={{ display: "flex", gap: ".25rem", marginBottom: "1.5rem", flexWrap: "wrap" }}>
        <Link href="/admin" style={sub}>Overview</Link>
        <Link href="/newsroom" style={sub}>Newsroom</Link>
        <Link href="/admin/surveys" style={sub}>Surveys</Link>
        <Link href="/admin/team" style={sub}>Team</Link>
      </div>
      {children}
    </AdminGate>
  );
}
