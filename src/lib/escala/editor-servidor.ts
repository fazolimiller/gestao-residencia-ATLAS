import "server-only";
import { redirect } from "next/navigation";
import { exigirUsuario, type UsuarioSessao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { hojeBrasil } from "@/lib/datas";
import { podeFazer } from "@/lib/rbac/permissoes";
import { liberacaoAtiva } from "@/lib/escala/liberacao";
import { diaIso } from "@/lib/escala/servico";

export type EditorDaEscala = {
  usuario: UsuarioSessao;
  /** Coordenação: edita, publica o mês e vê tudo. */
  coordenacao: boolean;
  /** Residente com liberação em vigor: edita, e o que altera entra publicado na hora. */
  liberado: boolean;
  /** Último dia da liberação (aaaa-mm-dd), se houver. */
  liberadoAte: string | null;
};

/** Quem está vendo a Escala do mês e se pode editá-la (coordenação ou residente liberado). */
export async function editorDaEscala(usuario: UsuarioSessao): Promise<EditorDaEscala> {
  const coordenacao = podeFazer(usuario.perfil, "escala.gerenciar");
  if (coordenacao || usuario.perfil !== "RESIDENT") return { usuario, coordenacao, liberado: false, liberadoAte: null };
  const perfil = await db.residentProfile.findUnique({ where: { userId: usuario.id }, select: { scheduleEditorUntil: true } });
  const ate = perfil?.scheduleEditorUntil ? diaIso(perfil.scheduleEditorUntil) : null;
  return { usuario, coordenacao, liberado: liberacaoAtiva(ate, hojeBrasil()), liberadoAte: ate };
}

/**
 * Exige poder editar a Escala do mês: coordenação ou residente com liberação em vigor. A conferência
 * é feita a cada ação no servidor, então a liberação vencida deixa de valer na hora.
 */
export async function exigirEditorDaEscala(): Promise<EditorDaEscala> {
  const editor = await editorDaEscala(await exigirUsuario());
  if (!editor.coordenacao && !editor.liberado) redirect("/?acesso=negado");
  return editor;
}
