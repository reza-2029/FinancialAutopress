import { SignUp } from "@clerk/nextjs";
import { Suspense } from "react";
import { clerkConfigured } from "@/lib/clerk-config";
import AuthUnavailable from "@/components/AuthUnavailable";

/** Reached from an admin invitation email. Sign-up is invite-only. */
export default function Page() {
  if (!clerkConfigured()) return <AuthUnavailable action="Admin sign-up" />;

  return (
    <main style={{ display: "grid", justifyItems: "center", gap: "1rem" }}>
      <p style={{ color: "var(--muted)", margin: 0 }}>Accept your admin invitation.</p>
      <Suspense>
        <SignUp />
      </Suspense>
    </main>
  );
}
