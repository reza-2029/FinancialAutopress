import AdminGate from "@/components/AdminGate";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AdminGate returnTo="/newsroom">{children}</AdminGate>;
}
