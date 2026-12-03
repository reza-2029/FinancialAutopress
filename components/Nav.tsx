import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { getAdmin, isSignedIn } from "@/lib/admin";

const tab: React.CSSProperties = {
  padding: ".5rem .9rem",
  border: "1px solid var(--line)",
  borderRadius: 6,
  textDecoration: "none",
  color: "var(--fg)",
};

export default async function Nav() {
  const admin = await getAdmin();
  const signedIn = admin ? true : await isSignedIn();

  return (
    <nav
      style={{
        display: "flex",
        gap: ".5rem",
        alignItems: "center",
        marginBottom: "2rem",
        paddingBottom: "1rem",
        borderBottom: "1px solid var(--line)",
        flexWrap: "wrap",
      }}
    >
      <strong style={{ marginRight: ".75rem", letterSpacing: ".06em" }}>
        BELLWETHER
      </strong>
      <Link href="/newspaper" style={tab}>
        The newspaper
      </Link>
      {admin && (
        <Link href="/admin" style={tab}>
          Admin
        </Link>
      )}
      <span style={{ flex: 1 }} />
      {signedIn ? (
        <UserButton />
      ) : (
        <Link href="/sign-in" style={{ ...tab, color: "var(--muted)", fontSize: ".85rem" }}>
          Admin sign in
        </Link>
      )}
    </nav>
  );
}
