import { redirect } from "next/navigation";
import { exigirUsuario } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";

/**
 * O grupo "Desempenho" do menu só abre e fecha. Por enquanto só a tela de quadrimestres
 * (coordenação) está pronta; os demais subitens chegam nos próximos passos.
 */
export default async function Desempenho() {
  const usuario = await exigirUsuario();
  redirect(podeFazer(usuario.perfil, "desempenho.gerenciar") ? "/desempenho/configuracoes" : "/");
}
