import { AppShell } from "@/components/layout/app-shell";
import { exigirUsuario } from "@/lib/auth/sessao";

export default async function LayoutApp({ children }: LayoutProps<"/">) {
  const usuario = await exigirUsuario();
  return <AppShell usuario={{ nome: usuario.nome, perfil: usuario.perfil }}>{children}</AppShell>;
}
