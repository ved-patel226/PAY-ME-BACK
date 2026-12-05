import { ScanProvider } from "@/components/ScanProvider";

export default function ScanLayout({ children }: { children: React.ReactNode }) {
  return <ScanProvider>{children}</ScanProvider>;
}
