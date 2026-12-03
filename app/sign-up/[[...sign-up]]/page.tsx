import { SignUp } from "@clerk/nextjs";
import { Suspense } from "react";

/** Reached from an admin invitation email. Sign-up is invite-only. */
export default function Page() {
  return (
    <main style={{ display: "grid", justifyItems: "center", gap: "1rem" }}>
      <p style={{ color: "var(--muted)", margin: 0 }}>Accept your admin invitation.</p>
      <Suspense>
        <SignUp />
      </Suspense>
    </main>
  );
}
