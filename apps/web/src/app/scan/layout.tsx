import { redirect } from "next/navigation";
import { ScanProvider } from "@/components/ScanProvider";
import { getUser } from "@/lib/auth";

// signed-in hosts can scan; participants use /j/<code> instead.
export default async function ScanLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!(await getUser())) redirect("/signin");
  return (
    <ScanProvider>
      <div className="app-bg" aria-hidden="true" />
      {children}
    </ScanProvider>
  );
}
