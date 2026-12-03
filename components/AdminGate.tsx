import { redirect } from "next/navigation";
import { getAdmin, isSignedIn } from "@/lib/admin";

/**
 * Server-side gate for admin pages. Signed-out visitors go to sign-in; a
 * signed-in non-admin sees a refusal, not the page.
 */
export default async function AdminGate({
  children,
  returnTo,
}: {
  children: React.ReactNode;
  returnTo: string;
}) {
  const admin = await getAdmin();
  if (admin) return <>{children}</>;

  if (!(await isSignedIn())) {
    redirect(`/sign-in?redirect_url=${encodeURIComponent(returnTo)}`);
  }

  return (
    <main>
      <h1>Not authorised</h1>
      <p>
        This account isn&apos;t an admin. Ask an existing admin to invite you from{" "}
        <strong>Admin → Team</strong>.
      </p>
    </main>
  );
}
