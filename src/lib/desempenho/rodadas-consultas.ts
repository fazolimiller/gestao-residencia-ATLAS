import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import type { FormKind } from "@/generated/prisma/client";
import { obterParametros, residentesDoQuadrimestre, type ResidenteLancamento } from "./consultas";
import type { ConteudoFormulario } from "./formularios";
import { notaEticaPonderada, progressoRodada, resultadoFeedback, situacaoRodada, type PapelAvaliador } from "./rodadas";
import { ehNumeroQuadrimestre, type NumeroQuadrimestre, type SituacaoFormulario } from "./regras";

export type Avaliador = { id: string; nome: string; papel: PapelAvaliador };

/** Quem avalia os residentes: preceptores e coordenadores ativos (lido uma vez por carregamento). */
const avaliadoresAtivos = cache(async (): Promise<Avaliador[]> => {
  const usuarios = await db.user.findMany({
    where: { active: true, role: { in: ["COORDINATOR", "PRECEPTOR"] } },
    select: { id: true, name: true, role: true },
    orderBy: { name: "asc" },
  });
  return usuarios.map((u) => ({ id: u.id, nome: u.name, papel: u.role as PapelAvaliador }));
});

export type RodadaResumo = {
  id: string;
  tipo: FormKind;
  anoResidencia: number;
  numero: NumeroQuadrimestre;
  prazo: string;
  finalizada: boolean;
  notasPublicadasEm: Date | null;
  arquivadaEm: Date | null;
  versao: number;
  situacao: SituacaoFormulario;
};

type RodadaBruta = {
  id: string;
  kind: FormKind;
  deadline: Date;
  status: "OPEN" | "FINALIZED";
  gradesPublishedAt: Date | null;
  archivedAt: Date | null;
  term: { academicYear: number; number: number };
  version: { version: number };
};

function resumo(r: RodadaBruta, hoje: string): RodadaResumo {
  const prazo = r.deadline.toISOString().slice(0, 10);
  const finalizada = r.status === "FINALIZED";
  return {
    id: r.id,
    tipo: r.kind,
    anoResidencia: r.term.academicYear,
    numero: (ehNumeroQuadrimestre(r.term.number) ? r.term.number : 1) as NumeroQuadrimestre,
    prazo,
    finalizada,
    notasPublicadasEm: r.gradesPublishedAt,
    arquivadaEm: r.archivedAt,
    versao: r.version.version,
    situacao: situacaoRodada({ finalizada, prazo }, hoje),
  };
}

const INCLUIR_RESUMO = {
  term: { select: { academicYear: true, number: true } },
  version: { select: { version: true } },
} as const;

/** Rodadas de um tipo, da mais recente para a mais antiga. */
export async function rodadasDoTipo(tipo: FormKind, hoje: string): Promise<RodadaResumo[]> {
  const rodadas = await db.formRound.findMany({
    where: { kind: tipo },
    include: INCLUIR_RESUMO,
    orderBy: [{ term: { academicYear: "desc" } }, { term: { number: "desc" } }],
  });
  return rodadas.map((r) => resumo(r, hoje));
}

/** Situação de cada tipo de rodada por quadrimestre ("2026-3" → situação), para a tela de Quadrimestres. */
export async function situacoesPorQuadrimestre(
  hoje: string,
): Promise<Map<string, { avaliacao: SituacaoFormulario; feedback: SituacaoFormulario }>> {
  const rodadas = await db.formRound.findMany({ include: INCLUIR_RESUMO });
  const mapa = new Map<string, { avaliacao: SituacaoFormulario; feedback: SituacaoFormulario }>();
  for (const r of rodadas) {
    const chave = `${r.term.academicYear}-${r.term.number}`;
    const atual = mapa.get(chave) ?? { avaliacao: "nao_aberto", feedback: "nao_aberto" };
    const s = resumo(r, hoje).situacao;
    mapa.set(chave, r.kind === "EVALUATION" ? { ...atual, avaliacao: s } : { ...atual, feedback: s });
  }
  return mapa;
}

export type RodadaCompleta = RodadaResumo & {
  perguntas: { id: string; titulo: string; descricao: string | null }[];
  conteudo: ConteudoFormulario;
};

export async function carregarRodada(id: string, hoje: string): Promise<RodadaCompleta | null> {
  const r = await db.formRound.findUnique({
    where: { id },
    include: {
      term: { select: { academicYear: true, number: true } },
      version: { include: { questions: { orderBy: { position: "asc" } } } },
    },
  });
  if (!r) return null;
  const perguntas = r.version.questions.map((q) => ({ id: q.id, titulo: q.title, descricao: q.description }));
  return {
    ...resumo(r, hoje),
    perguntas,
    conteudo: {
      titulo: r.version.title,
      instrucoes: r.version.instructions,
      permiteComentario: r.version.allowComment,
      perguntas: perguntas.map((p) => ({ titulo: p.titulo, descricao: p.descricao })),
    },
  };
}

export type RespostaResumo = {
  respondente: string;
  papel: PapelAvaliador | "RESIDENT";
  alvo: string;
  pulou: boolean;
  notas: number[];
  comentario: string | null;
};

/** Respostas de uma rodada (com as notas na ordem das perguntas). O chamador garante quem pode ver. */
export async function respostasDaRodada(
  roundId: string,
  filtro: { respondente?: string; alvo?: string } = {},
): Promise<RespostaResumo[]> {
  const respostas = await db.formResponse.findMany({
    where: { roundId, respondentId: filtro.respondente, targetId: filtro.alvo },
    include: { answers: { include: { question: { select: { position: true } } } } },
  });
  return respostas.map((r) => ({
    respondente: r.respondentId,
    papel: r.respondentRole as RespostaResumo["papel"],
    alvo: r.targetId,
    pulou: r.skipped,
    notas: [...r.answers].sort((a, b) => a.question.position - b.question.position).map((a) => a.score),
    comentario: r.comment,
  }));
}

/** Avaliação: residentes avaliados na rodada (os do quadrimestre) e avaliadores, com o progresso. */
export async function participantesDaAvaliacao(rodada: RodadaResumo, hoje: string) {
  const [residentes, avaliadores, respostas] = await Promise.all([
    residentesDoQuadrimestre(rodada.anoResidencia, rodada.numero, hoje),
    avaliadoresAtivos(),
    db.formResponse.findMany({ where: { roundId: rodada.id }, select: { respondentId: true, targetId: true } }),
  ]);
  const progresso = progressoRodada(
    avaliadores.map((a) => a.id),
    residentes.map((r) => r.id),
    respostas.map((r) => ({ respondente: r.respondentId, alvo: r.targetId })),
  );
  return { residentes, avaliadores, progresso };
}

/** Notas calculadas de cada residente da rodada (média ponderada normalizada para 0 a 10). */
export async function calcularNotasEticas(rodada: RodadaCompleta, hoje: string) {
  const [{ residentes }, respostas, parametros] = await Promise.all([
    participantesDaAvaliacao(rodada, hoje),
    respostasDaRodada(rodada.id),
    obterParametros(),
  ]);
  return residentes.map((r) => {
    const doResidente = respostas.filter((x) => x.alvo === r.id && !x.pulou && x.papel !== "RESIDENT");
    const calculo = notaEticaPonderada(
      doResidente.map((x) => ({ papel: x.papel as "COORDINATOR" | "PRECEPTOR", notas: x.notas })),
      parametros,
    );
    return { residente: r, ...calculo };
  });
}

// ---------------------------------------------------------------------------
// Feedback (residentes avaliam o staff). Anonimato na tela: as funções abaixo NUNCA devolvem
// quem respondeu. Só a ação "Identificar autor" (com justificativa e auditoria) revela o autor.
// ---------------------------------------------------------------------------

/** Feedback: residentes do quadrimestre respondem sobre cada preceptor e coordenador ativo. */
export async function participantesDoFeedback(rodada: RodadaResumo, hoje: string) {
  const [residentes, staff, respostas] = await Promise.all([
    residentesDoQuadrimestre(rodada.anoResidencia, rodada.numero, hoje),
    avaliadoresAtivos(),
    db.formResponse.findMany({ where: { roundId: rodada.id }, select: { respondentId: true, targetId: true } }),
  ]);
  const progresso = progressoRodada(
    residentes.map((r) => r.id),
    staff.map((s) => s.id),
    respostas.map((r) => ({ respondente: r.respondentId, alvo: r.targetId })),
  );
  return { residentes, staff, progresso };
}

export type ComentarioAnonimo = { id: string; texto: string; data: Date };

export type ResultadoAnonimo = {
  alvo: string;
  medias: (number | null)[];
  geral: number | null;
  respostas: number;
  naoAvaliaram: number;
  comentarios: ComentarioAnonimo[];
};

/** Resultado do Feedback por membro do staff, sem identificar quem respondeu. */
export async function resultadosAnonimos(
  rodada: RodadaCompleta,
  filtro: { alvo?: string } = {},
): Promise<ResultadoAnonimo[]> {
  const respostas = await db.formResponse.findMany({
    where: { roundId: rodada.id, targetId: filtro.alvo },
    // Sem respondentId de propósito.
    select: {
      id: true,
      targetId: true,
      skipped: true,
      comment: true,
      updatedAt: true,
      answers: { select: { score: true, question: { select: { position: true } } } },
    },
  });
  const porAlvo = new Map<string, typeof respostas>();
  for (const r of respostas) porAlvo.set(r.targetId, [...(porAlvo.get(r.targetId) ?? []), r]);

  return [...porAlvo.entries()].map(([alvo, lista]) => {
    const validas = lista.filter((r) => !r.skipped);
    const calculo = resultadoFeedback(
      validas.map((r) => ({
        notas: [...r.answers].sort((a, b) => a.question.position - b.question.position).map((a) => a.score),
      })),
      rodada.perguntas.length,
    );
    return {
      alvo,
      ...calculo,
      naoAvaliaram: lista.length - validas.length,
      comentarios: validas
        .filter((r) => r.comment)
        .map((r) => ({ id: r.id, texto: r.comment!, data: r.updatedAt }))
        .sort((a, b) => a.data.getTime() - b.data.getTime()),
    };
  });
}

export type { ResidenteLancamento };
