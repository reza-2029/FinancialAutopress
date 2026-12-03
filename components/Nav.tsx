import Link from "next/link";

const tab: React.CSSProperties = {
  padding: ".5rem .9rem",
  border: "1px solid var(--line)",
  borderRadius: 6,
  textDecoration: "none",
  color: "var(--fg)",
};

export default function Nav() {
  return (
    <nav
      style={{
        display: "flex",
        gap: ".5rem",
        alignItems: "baseline",
        marginBottom: "2rem",
        paddingBottom: "1rem",
        borderBottom: "1px solid var(--line)",
        flexWrap: "wrap",
      }}
    >
      <strong style={{ marginRight: ".75rem", letterSpacing: ".06em" }}>
        BELLWETHER
      </strong>
      <Link href="/newsroom" style={tab}>
        Newsroom
      </Link>
      <Link href="/newspaper" style={tab}>
        The newspaper
      </Link>
    </nav>
  );
}
