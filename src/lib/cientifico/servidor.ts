import "server-only";
import { db } from "@/lib/db";
import { exigirUsuario, type UsuarioSessao } from "@/lib/auth/sessao";
import { cache } from "react";
import { formatarDiaCalendario, hojeDia } from "@/lib/datas";
import { ROTULO_ETAPA, pendenciasDoUsuario, type PapelNoProjeto } from "@/lib/cientifico/regras";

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

export type PrazoVencido = { chave: string; mensagem: string; link: string };

/**
 * Prazos vencidos (do trabalho ou de etapas) que o usuário vê no Início e no sino: os dos trabalhos em que
 * participa e, para a coordenação, os de todos os trabalhos. Calculado a cada carregamento; nada é gravado.
 * `cache` evita repetir a consulta quando o layout e a página pedem a mesma coisa.
 */
export const prazosVencidos = cache(async (usuarioId: string, perfil: UsuarioSessao["perfil"]): Promise<PrazoVencido[]> => {
  const usuario = { id: usuarioId, perfil };
  const hoje = hojeDia();
  const projetos = await db.project.findMany({
    where: {
      situation: "ACTIVE",
      ...(usuario.perfil === "COORDINATOR" ? {} : { members: { some: { userId: usuario.id } } }),
      OR: [
        { dueDate: { lt: hoje } },
        { steps: { some: { plannedDate: { lt: hoje }, state: { in: ["PENDING", "IN_PROGRESS"] } } } },
      ],
    },
    select: {
      id: true,
      title: true,
      situation: true,
      dueDate: true,
      members: { select: { userId: true, role: true } },
      steps: { select: { stage: true, state: true, plannedDate: true } },
    },
    take: 100,
  });
  return pendenciasDoUsuario(usuario, projetos, hoje).map((p) => ({
    chave: `${p.projetoId}:${p.tipo}:${p.etapa ?? "projeto"}`,
    mensagem:
      p.tipo === "PROJETO"
        ? `Prazo do trabalho vencido em ${formatarDiaCalendario(p.dataPrevista)}: ${p.titulo}`
        : `Etapa "${ROTULO_ETAPA[p.etapa!]}" atrasada desde ${formatarDiaCalendario(p.dataPrevista)}: ${p.titulo}`,
    link: `/cientifico/trabalhos/${p.projetoId}`,
  }));
});
