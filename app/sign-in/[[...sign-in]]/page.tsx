import { SignIn } from "@clerk/nextjs";
import { Suspense } from "react";

export default function Page() {
  return (
    <main style={{ display: "grid", justifyItems: "center", gap: "1rem" }}>
      <p style={{ color: "var(--muted)", margin: 0 }}>Admin sign-in. Readers don&apos;t need an account.</p>
      <Suspense>
        <SignIn />
      </Suspense>
    </main>
  );
}
