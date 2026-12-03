import { SignIn } from "@clerk/nextjs";
import { Suspense } from "react";
import { clerkConfigured } from "@/lib/clerk-config";
import AuthUnavailable from "@/components/AuthUnavailable";

export default function Page() {
  if (!clerkConfigured()) return <AuthUnavailable action="Admin sign-in" />;

  return (
    <main style={{ display: "grid", justifyItems: "center", gap: "1rem" }}>
      <p style={{ color: "var(--muted)", margin: 0 }}>Admin sign-in. Readers don&apos;t need an account.</p>
      <Suspense>
        <SignIn />
      </Suspense>
    </main>
  );
}
