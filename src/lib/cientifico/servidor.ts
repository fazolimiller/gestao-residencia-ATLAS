import "server-only";
import { db } from "@/lib/db";
import { exigirUsuario, type UsuarioSessao } from "@/lib/auth/sessao";
import type { PapelNoProjeto } from "@/lib/cientifico/regras";

export async function papelNoProjeto(projetoId: string, usuarioId: string): Promise<PapelNoProjeto | null> {
  const m = await db.projectMember.findUnique({
    where: { projectId_userId: { projectId: projetoId, userId: usuarioId } },
    select: { role: true },
  });
  return m?.role ?? null;
}

/** Usuário logado + papel dele no projeto (nulo se não participa). Redireciona se não estiver logado. */
export async function usuarioEPapel(projetoId: string): Promise<{ usuario: UsuarioSessao; papel: PapelNoProjeto | null }> {
  const usuario = await exigirUsuario();
  return { usuario, papel: await papelNoProjeto(projetoId, usuario.id) };
}

/** Registra um evento no histórico do projeto. */
export async function registrarEvento(projetoId: string, mensagem: string, autorId: string | null) {
  await db.projectUpdate.create({ data: { projectId: projetoId, kind: "EVENT", authorId: autorId, message: mensagem } });
}
