import AdminGate from "@/components/AdminGate";

// Never prerender: the gate below depends on the request's session, and on a
// build without Clerk keys it would bake "admin auth unavailable" into a
// static page that survives the keys being added later.
export const dynamic = "force-dynamic";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AdminGate returnTo="/newsroom">{children}</AdminGate>;
}
