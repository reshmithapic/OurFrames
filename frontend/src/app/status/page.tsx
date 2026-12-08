import { SystemStatus } from "@/components/layout/SystemStatus";
import { Logo } from "@/components/layout/Logo";

export default function StatusPage() {
  return (
    <main className="flex flex-1 flex-col items-center gap-8 px-4 py-16">
      <Logo />
      <SystemStatus />
    </main>
  );
}
