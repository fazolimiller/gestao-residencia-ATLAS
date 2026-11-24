import { AppShell } from "@/components/layout/app-shell";

export default function LayoutApp({ children }: LayoutProps<"/">) {
  return <AppShell>{children}</AppShell>;
}
