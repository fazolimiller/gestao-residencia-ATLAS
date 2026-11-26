import { redirect } from "next/navigation";
import { exigirUsuario } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";

/**
 * O grupo "Desempenho" do menu só abre e fecha. Leva ao Histórico quem pode vê-lo (residente e
 * coordenação) e à Avaliação o preceptor.
 */
export default async function Desempenho() {
  const usuario = await exigirUsuario();
  const veHistorico =
    podeFazer(usuario.perfil, "desempenho.gerenciar") || podeFazer(usuario.perfil, "desempenho.historico_proprio");
  if (veHistorico) redirect("/desempenho/historico");
  redirect(podeFazer(usuario.perfil, "desempenho.avaliar") ? "/desempenho/avaliacao" : "/");
}
