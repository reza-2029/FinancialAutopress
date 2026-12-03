import Link from "next/link";
import AdminGate from "@/components/AdminGate";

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
