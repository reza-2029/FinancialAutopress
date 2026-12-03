import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { getAdmin, isSignedIn } from "@/lib/admin";
import { clerkConfigured } from "@/lib/clerk-config";

const tab: React.CSSProperties = {
  padding: ".5rem .9rem",
  border: "1px solid var(--line)",
  borderRadius: 6,
  textDecoration: "none",
  color: "var(--fg)",
};

export default async function Nav() {
  // Without Clerk there is no session to look up and no <UserButton/> that can
  // mount, so skip both rather than render an auth control that would throw.
  const auth = clerkConfigured();
  const admin = auth ? await getAdmin() : null;
  const signedIn = admin ? true : auth ? await isSignedIn() : false;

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
      <Link
        href="/"
        style={{
          marginRight: ".75rem",
          letterSpacing: ".06em",
          fontWeight: 700,
          textDecoration: "none",
          color: "var(--fg)",
        }}
      >
        BELLWETHER
      </Link>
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
        auth && (
          <Link href="/sign-in" style={{ ...tab, color: "var(--muted)", fontSize: ".85rem" }}>
            Admin sign in
          </Link>
        )
      )}
    </nav>
  );
}
