import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import type { FormKind } from "@/generated/prisma/client";
import { obterParametros, residentesDoQuadrimestre, type ResidenteLancamento } from "./consultas";
import type { ConteudoFormulario, TipoPergunta } from "./formularios";
import {
  avaliacaoAnterior,
  avaliacaoParaResidente,
  formularioDivisivel,
  notaEticaPonderada,
  partesDaMantida,
  separarPorParte,
  progressoRodada,
  resultadoFeedback,
  resumoJulgamento,
  situacaoRodada,
  type AvaliacaoDoResidente,
  type Julgamento,
  type NotasPorParte,
  type PapelAvaliador,
  type RespostaPergunta,
} from "./rodadas";
import {
  rotuloAnoResidencia,
  rotuloPeriodo as rotuloPeriodoDoTipo,
  type NumeroQuadrimestre,
  type SituacaoFormulario,
} from "./regras";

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
  /** Quadrimestre (1 a 3) na Avaliação; semestre (1 e 2) no Feedback. */
  numero: number;
  /** "2º Quadrimestre" ou "1º Semestre". */
  rotuloPeriodo: string;
  /** "2º Quadrimestre de 2026/2027". */
  rotulo: string;
  prazo: string;
  finalizada: boolean;
  notasPublicadasEm: Date | null;
  /** As notas publicadas saíram divididas em Prática e Ético-profissional. */
  notasDivididas: boolean;
  arquivadaEm: Date | null;
  versao: number;
  situacao: SituacaoFormulario;
};

type RodadaBruta = {
  id: string;
  kind: FormKind;
  academicYear: number;
  period: number;
  deadline: Date;
  status: "OPEN" | "FINALIZED";
  gradesPublishedAt: Date | null;
  gradesSplit: boolean;
  archivedAt: Date | null;
  version: { version: number };
};

function resumo(r: RodadaBruta, hoje: string): RodadaResumo {
  const prazo = r.deadline.toISOString().slice(0, 10);
  const finalizada = r.status === "FINALIZED";
  const rotuloPeriodo = rotuloPeriodoDoTipo(r.kind, r.period);
  return {
    id: r.id,
    tipo: r.kind,
    anoResidencia: r.academicYear,
    numero: r.period,
    rotuloPeriodo,
    rotulo: `${rotuloPeriodo} de ${rotuloAnoResidencia(r.academicYear)}`,
    prazo,
    finalizada,
    notasPublicadasEm: r.gradesPublishedAt,
    notasDivididas: r.gradesSplit,
    arquivadaEm: r.archivedAt,
    versao: r.version.version,
    situacao: situacaoRodada({ finalizada, prazo }, hoje),
  };
}

const INCLUIR_RESUMO = { version: { select: { version: true } } } as const;

/** Rodadas de um tipo, da mais recente para a mais antiga. */
export async function rodadasDoTipo(tipo: FormKind, hoje: string): Promise<RodadaResumo[]> {
  const rodadas = await db.formRound.findMany({
    where: { kind: tipo },
    include: INCLUIR_RESUMO,
    orderBy: [{ academicYear: "desc" }, { period: "desc" }],
  });
  return rodadas.map((r) => resumo(r, hoje));
}

/** Situação da Avaliação por quadrimestre ("2026-3" → situação), para a tela de Quadrimestres. */
export async function situacoesPorQuadrimestre(hoje: string): Promise<Map<string, SituacaoFormulario>> {
  const rodadas = await db.formRound.findMany({ where: { kind: "EVALUATION" }, include: INCLUIR_RESUMO });
  return new Map(rodadas.map((r) => [`${r.academicYear}-${r.period}`, resumo(r, hoje).situacao]));
}

export type PerguntaDaRodada = { id: string; tipo: TipoPergunta; titulo: string; descricao: string | null; secao: string | null };

export type RodadaCompleta = RodadaResumo & {
  perguntas: PerguntaDaRodada[];
  conteudo: ConteudoFormulario;
};

export async function carregarRodada(id: string, hoje: string): Promise<RodadaCompleta | null> {
  const r = await db.formRound.findUnique({
    where: { id },
    include: { version: { include: { questions: { orderBy: { position: "asc" } } } } },
  });
  if (!r) return null;
  const perguntas: PerguntaDaRodada[] = r.version.questions.map((q) => ({
    id: q.id,
    tipo: q.kind === "TEXT" ? "aberta" : "nota",
    titulo: q.title,
    descricao: q.description,
    secao: q.section,
  }));
  return {
    ...resumo(r, hoje),
    perguntas,
    conteudo: {
      titulo: r.version.title,
      instrucoes: r.version.instructions,
      permiteComentario: r.version.allowComment,
      perguntas: perguntas.map((p) => ({ tipo: p.tipo, titulo: p.titulo, descricao: p.descricao, secao: p.secao })),
    },
  };
}

type RespostaBruta = {
  answers: { questionId: string; score: number | null; text: string | null }[];
};

/** Respostas na ordem das perguntas (pergunta aberta em branco = sem nota e sem texto). */
function itensNaOrdem(perguntas: PerguntaDaRodada[], r: RespostaBruta): RespostaPergunta[] {
  const porPergunta = new Map(r.answers.map((a) => [a.questionId, a]));
  return perguntas.map((p) => {
    const a = porPergunta.get(p.id);
    return { nota: a?.score ?? null, texto: a?.text ?? null };
  });
}

/** Só as notas das perguntas de nota, na ordem (nula = N/A). */
function notasDasPerguntas(perguntas: PerguntaDaRodada[], itens: RespostaPergunta[]): (number | null)[] {
  return perguntas.flatMap((p, i) => (p.tipo === "nota" ? [itens[i].nota] : []));
}

export type RespostaResumo = {
  id: string;
  respondente: string;
  papel: PapelAvaliador | "RESIDENT";
  alvo: string;
  pulou: boolean;
  /** Notas das perguntas de nota, na ordem (sem os N/A). Com média mantida, só essa média. */
  notas: number[];
  /** Avaliação: média mantida da avaliação anterior ("Manter"), sem notas por pergunta. */
  mantida: { media: number; rotulo: string | null; pelaCoordenacao: boolean; rodadaId: string | null } | null;
  /** Resposta de cada pergunta, na ordem das perguntas. */
  itens: RespostaPergunta[];
  comentario: string | null;
  /** Julgamento da coordenação (nulo em quem optou por não avaliar). */
  julgamento: Julgamento | null;
  /** Quando a resposta foi gravada ou alterada pela última vez. */
  data: Date;
};

/** Respostas de uma rodada (na ordem das perguntas). O chamador garante quem pode ver. */
export async function respostasDaRodada(
  rodada: Pick<RodadaCompleta, "id" | "perguntas">,
  filtro: { respondente?: string; alvo?: string } = {},
): Promise<RespostaResumo[]> {
  const respostas = await db.formResponse.findMany({
    where: { roundId: rodada.id, respondentId: filtro.respondente, targetId: filtro.alvo },
    include: {
      answers: { select: { questionId: true, score: true, text: true } },
      keptFrom: { select: { kind: true, period: true, academicYear: true } },
    },
  });
  return respostas.map((r) => {
    const itens = itensNaOrdem(rodada.perguntas, r);
    const mantida =
      r.keptScore === null
        ? null
        : {
            media: Number(r.keptScore),
            pelaCoordenacao: r.keptById !== null,
            rodadaId: r.keptFromId,
            rotulo: r.keptFrom
              ? `${rotuloPeriodoDoTipo(r.keptFrom.kind, r.keptFrom.period)} de ${rotuloAnoResidencia(r.keptFrom.academicYear)}`
              : null,
          };
    return {
      id: r.id,
      respondente: r.respondentId,
      papel: r.respondentRole as RespostaResumo["papel"],
      alvo: r.targetId,
      pulou: r.skipped,
      mantida,
      notas: mantida
        ? [mantida.media]
        : notasDasPerguntas(rodada.perguntas, itens).filter((n): n is number => n !== null),
      itens,
      comentario: r.comment,
      julgamento: r.skipped ? null : (r.review ?? "PENDING"),
      data: r.updatedAt,
    };
  });
}

/** Só as respostas que entram na nota e no que o avaliado vê: aprovadas pela coordenação. */
function aprovada(r: Pick<RespostaResumo, "pulou" | "julgamento">): boolean {
  return !r.pulou && r.julgamento === "APPROVED";
}

/** Avaliação: residentes avaliados na rodada (os do quadrimestre) e avaliadores, com o progresso. */
export async function participantesDaAvaliacao(rodada: RodadaResumo, hoje: string) {
  const [residentes, avaliadores, respostas] = await Promise.all([
    residentesDoQuadrimestre(rodada.anoResidencia, rodada.numero as NumeroQuadrimestre, hoje),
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

/** Notas de cada avaliação separadas em Prática e Ético-profissional (resposta → partes). */
async function partesDasRespostas(rodada: RodadaCompleta, respostas: RespostaResumo[]): Promise<Map<string, NotasPorParte>> {
  const mantidas = respostas.filter((r) => r.mantida !== null);
  // A média mantida não tem notas por pergunta: busca as avaliações originais dos mesmos avaliadores.
  const originais = mantidas.length
    ? await db.formResponse.findMany({
        where: {
          round: { kind: "EVALUATION" },
          respondentId: { in: [...new Set(mantidas.map((r) => r.respondente))] },
          targetId: { in: [...new Set(mantidas.map((r) => r.alvo))] },
        },
        select: {
          roundId: true,
          respondentId: true,
          targetId: true,
          keptFromId: true,
          answers: { select: { score: true, question: { select: { section: true } } } },
        },
      })
    : [];
  const chave = (rodadaId: string, respondente: string, alvo: string) => `${rodadaId}|${respondente}|${alvo}`;
  const porChave = new Map(
    originais.map((o) => [
      chave(o.roundId, o.respondentId, o.targetId),
      { mantidaDe: o.keptFromId, itens: o.answers.map((a) => ({ secao: a.question.section, nota: a.score })) },
    ]),
  );
  return new Map(
    respostas.map((r) => [
      r.id,
      r.mantida
        ? partesDaMantida(r.mantida, (id) => porChave.get(chave(id, r.respondente, r.alvo)))
        : separarPorParte(rodada.perguntas.map((p, i) => ({ secao: p.secao, nota: p.tipo === "nota" ? r.itens[i].nota : null }))),
    ]),
  );
}

/**
 * Notas calculadas de cada residente da rodada (média ponderada, de 1 a 10), só com as avaliações
 * aprovadas. Com a Prática provisória ligada e um formulário com as duas partes (`dividida`), as
 * perguntas psicomotoras geram a `pratica` e as demais, a `nota` Ético-profissional.
 */
export async function calcularNotasEticas(rodada: RodadaCompleta, hoje: string) {
  const [{ residentes }, respostas, parametros] = await Promise.all([
    participantesDaAvaliacao(rodada, hoje),
    respostasDaRodada(rodada),
    obterParametros(),
  ]);
  const dividida = parametros.praticaDaAvaliacao && formularioDivisivel(rodada.perguntas);
  const partes = dividida ? await partesDasRespostas(rodada, respostas) : null;
  const linhas = residentes.map((r) => {
    // Só as avaliações aprovadas pela coordenação (as da própria coordenação já entram aprovadas).
    const doResidente = respostas.filter((x) => x.alvo === r.id && aprovada(x) && x.papel !== "RESIDENT");
    const calcular = (notas: (x: RespostaResumo) => number[]) =>
      notaEticaPonderada(
        doResidente.map((x) => ({ papel: x.papel as PapelAvaliador, notas: notas(x) })),
        parametros,
      );
    return {
      residente: r,
      ...calcular((x) => partes?.get(x.id)?.etica ?? x.notas),
      pratica: partes ? calcular((x) => partes.get(x.id)!.pratica).nota : null,
    };
  });
  return { dividida, linhas };
}

export type MediaAnterior = { media: number; rodadaId: string; rotulo: string };

/**
 * Média da avaliação anterior mais recente que o avaliador fez a cada residente (antes desta rodada),
 * para mostrar na lista e para o "Manter". Residente sem avaliação anterior com nota fica de fora.
 */
export async function mediasAnteriores(
  rodada: Pick<RodadaResumo, "anoResidencia" | "numero">,
  avaliadorId: string,
  residenteIds: string[],
): Promise<Map<string, MediaAnterior>> {
  return (await mediasAnterioresPorAvaliador(rodada, [avaliadorId], residenteIds)).get(avaliadorId) ?? new Map();
}

/** O mesmo que `mediasAnteriores`, para vários avaliadores: avaliador → residente → média anterior. */
async function mediasAnterioresPorAvaliador(
  rodada: Pick<RodadaResumo, "anoResidencia" | "numero">,
  avaliadorIds: string[],
  residenteIds: string[],
): Promise<Map<string, Map<string, MediaAnterior>>> {
  if (avaliadorIds.length === 0 || residenteIds.length === 0) return new Map();
  const respostas = await db.formResponse.findMany({
    where: {
      respondentId: { in: avaliadorIds },
      targetId: { in: residenteIds },
      skipped: false,
      // Avaliação invalidada pela coordenação não serve para o "Manter".
      review: { not: "INVALIDATED" },
      round: {
        kind: "EVALUATION",
        OR: [
          { academicYear: { lt: rodada.anoResidencia } },
          { academicYear: rodada.anoResidencia, period: { lt: rodada.numero } },
        ],
      },
    },
    select: {
      respondentId: true,
      targetId: true,
      keptScore: true,
      answers: { select: { score: true } },
      round: { select: { id: true, kind: true, academicYear: true, period: true } },
    },
  });
  const porPar = new Map<string, typeof respostas>();
  for (const r of respostas) {
    const par = `${r.respondentId}|${r.targetId}`;
    porPar.set(par, [...(porPar.get(par) ?? []), r]);
  }

  const medias = new Map<string, Map<string, MediaAnterior>>();
  for (const lista of porPar.values()) {
    const { respondentId: avaliador, targetId: residente } = lista[0];
    const anterior = avaliacaoAnterior(
      lista.map((r) => ({
        anoResidencia: r.round.academicYear,
        numero: r.round.period,
        mantida: r.keptScore === null ? null : Number(r.keptScore),
        notas: r.answers.map((a) => a.score).filter((n): n is number => n !== null),
        round: r.round,
      })),
      rodada,
    );
    if (anterior) {
      if (!medias.has(avaliador)) medias.set(avaliador, new Map());
      medias.get(avaliador)!.set(residente, {
        media: anterior.media,
        rodadaId: anterior.round.id,
        rotulo: `${rotuloPeriodoDoTipo(anterior.round.kind, anterior.round.period)} de ${rotuloAnoResidencia(anterior.round.academicYear)}`,
      });
    }
  }
  return medias;
}

export type CopiaPossivel = { avaliadorId: string; residenteId: string; residente: string; anterior: MediaAnterior };

/**
 * Médias que a coordenação pode copiar no lugar dos preceptores: um item por preceptor e residente
 * ainda sem resposta nesta rodada e com avaliação anterior daquele preceptor. Quem já avaliou ou optou
 * por não avaliar fica de fora, para nada ser sobrescrito.
 */
export async function copiasPossiveis(rodada: RodadaResumo, hoje: string): Promise<CopiaPossivel[]> {
  const [{ residentes, avaliadores }, respostas] = await Promise.all([
    participantesDaAvaliacao(rodada, hoje),
    db.formResponse.findMany({ where: { roundId: rodada.id }, select: { respondentId: true, targetId: true } }),
  ]);
  const preceptores = avaliadores.filter((a) => a.papel === "PRECEPTOR");
  const medias = await mediasAnterioresPorAvaliador(
    rodada,
    preceptores.map((p) => p.id),
    residentes.map((r) => r.id),
  );
  const respondidas = new Set(respostas.map((r) => `${r.respondentId}|${r.targetId}`));
  return preceptores.flatMap((p) =>
    residentes.flatMap((r) => {
      const anterior = medias.get(p.id)?.get(r.id);
      if (!anterior || respondidas.has(`${p.id}|${r.id}`)) return [];
      return [{ avaliadorId: p.id, residenteId: r.id, residente: r.nome, anterior }];
    }),
  );
}

/**
 * Avaliações recebidas por um residente (só as aprovadas), só das rodadas com notas publicadas e não
 * arquivadas, da mais recente para a mais antiga. NUNCA devolve quem avaliou: só médias por pergunta e comentários.
 */
export async function avaliacoesRecebidas(
  residenteId: string,
  hoje: string,
): Promise<{ rodada: RodadaResumo; perguntas: DimensaoResultado[]; resultado: AvaliacaoDoResidente }[]> {
  const rodadas = await db.formRound.findMany({
    where: {
      kind: "EVALUATION",
      gradesPublishedAt: { not: null },
      archivedAt: null,
      responses: { some: { targetId: residenteId, skipped: false, review: "APPROVED" } },
    },
    select: { id: true },
    orderBy: [{ academicYear: "desc" }, { period: "desc" }],
  });
  const lista = await Promise.all(
    rodadas.map(async ({ id }) => {
      const rodada = await carregarRodada(id, hoje);
      if (!rodada) return null;
      // Só as avaliações aprovadas pela coordenação.
      const respostas = (await respostasDaRodada(rodada, { alvo: residenteId })).filter(aprovada);
      const indicesNota = rodada.perguntas.flatMap((p, i) => (p.tipo === "nota" ? [i] : []));
      const resultado = avaliacaoParaResidente(
        indicesNota.length,
        respostas.map((r) => ({
          pulou: r.pulou,
          mantida: r.mantida !== null,
          notasPorPergunta: indicesNota.map((i) => r.itens[i].nota),
          comentario: r.comentario,
        })),
      );
      const perguntas = dimensoesDaRodada(rodada);
      return { rodada: rodada as RodadaResumo, perguntas, resultado };
    }),
  );
  return lista.filter((x) => x !== null);
}

// ---------------------------------------------------------------------------
// Feedback (residentes avaliam o staff). Questionário anônimo: as funções abaixo NUNCA devolvem
// quem respondeu (o respondente só serve para contar quem ainda falta responder).
// ---------------------------------------------------------------------------

/** Feedback: residentes do ano da residência respondem sobre cada preceptor e coordenador ativo. */
export async function participantesDoFeedback(rodada: RodadaResumo, hoje: string) {
  const [residentes, staff, respostas] = await Promise.all([
    residentesDoQuadrimestre(rodada.anoResidencia, null, hoje),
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

export type TextoAnonimo = { id: string; texto: string; data: Date };

/** Respostas de uma pergunta aberta (ou do comentário livre das versões antigas). */
export type PerguntaAberta = { titulo: string; textos: TextoAnonimo[] };

export type ResultadoAnonimo = {
  alvo: string;
  /** Média de cada pergunta de nota, de 0 a 10 (só as respostas aprovadas). */
  medias: (number | null)[];
  geral: number | null;
  /** Respostas aprovadas (entram na nota). */
  respostas: number;
  naoAvaliaram: number;
  aguardando: number;
  invalidadas: number;
  abertas: PerguntaAberta[];
};

/** Pergunta de nota como aparece no resultado: título, descrição e seção, como no formulário. */
export type DimensaoResultado = { titulo: string; descricao: string | null; secao: string | null };

/** Perguntas de nota, na ordem (as colunas do resultado). */
export function dimensoesDaRodada(rodada: Pick<RodadaCompleta, "perguntas">): DimensaoResultado[] {
  return rodada.perguntas
    .filter((p) => p.tipo === "nota")
    .map((p) => ({ titulo: p.titulo, descricao: p.descricao, secao: p.secao }));
}

const SELECAO_ANONIMA = {
  id: true,
  targetId: true,
  skipped: true,
  comment: true,
  review: true,
  updatedAt: true,
  answers: { select: { questionId: true, score: true, text: true } },
} as const;

/**
 * Resultado do Feedback por membro do staff, sem identificar quem respondeu. Notas e respostas
 * abertas vêm só das respostas aprovadas pela coordenação.
 */
export async function resultadosAnonimos(
  rodada: RodadaCompleta,
  filtro: { alvo?: string } = {},
): Promise<ResultadoAnonimo[]> {
  const respostas = await db.formResponse.findMany({
    where: { roundId: rodada.id, targetId: filtro.alvo },
    // Sem respondentId de propósito.
    select: SELECAO_ANONIMA,
  });
  const porAlvo = new Map<string, typeof respostas>();
  for (const r of respostas) porAlvo.set(r.targetId, [...(porAlvo.get(r.targetId) ?? []), r]);

  return [...porAlvo.entries()].map(([alvo, lista]) => {
    const julgamentos = resumoJulgamento(lista.filter((r) => !r.skipped).map((r) => r.review));
    const aprovadas = lista
      .filter((r) => !r.skipped && r.review === "APPROVED")
      .map((r) => ({ id: r.id, data: r.updatedAt, comentario: r.comment, itens: itensNaOrdem(rodada.perguntas, r) }))
      .sort((a, b) => a.data.getTime() - b.data.getTime());
    const calculo = resultadoFeedback(
      aprovadas.map((r) => ({ notas: notasDasPerguntas(rodada.perguntas, r.itens) })),
      dimensoesDaRodada(rodada).length,
    );
    const abertas: PerguntaAberta[] = rodada.perguntas.flatMap((p, i) =>
      p.tipo === "aberta"
        ? [
            {
              titulo: p.titulo,
              textos: aprovadas.flatMap((r) => (r.itens[i].texto ? [{ id: `${r.id}-${i}`, texto: r.itens[i].texto!, data: r.data }] : [])),
            },
          ]
        : [],
    );
    if (rodada.conteudo.permiteComentario) {
      abertas.push({
        titulo: "Comentários",
        textos: aprovadas.flatMap((r) => (r.comentario ? [{ id: r.id, texto: r.comentario, data: r.data }] : [])),
      });
    }
    return {
      alvo,
      ...calculo,
      naoAvaliaram: lista.filter((r) => r.skipped).length,
      aguardando: julgamentos.aguardando,
      invalidadas: julgamentos.invalidadas,
      abertas,
    };
  });
}

export type RespostaParaJulgar = {
  id: string;
  alvo: string;
  julgamento: Julgamento;
  data: Date;
  /** Resposta de cada pergunta, na ordem das perguntas. */
  itens: RespostaPergunta[];
  comentario: string | null;
};

/**
 * Respostas do Feedback para a coordenação julgar (aprovar ou invalidar), sem quem respondeu.
 * Quem optou por não avaliar não entra (não há o que julgar).
 */
export async function respostasParaJulgar(rodada: RodadaCompleta): Promise<RespostaParaJulgar[]> {
  const respostas = await db.formResponse.findMany({
    where: { roundId: rodada.id, skipped: false },
    // Sem respondentId de propósito.
    select: SELECAO_ANONIMA,
    orderBy: { updatedAt: "asc" },
  });
  return respostas.map((r) => ({
    id: r.id,
    alvo: r.targetId,
    julgamento: r.review ?? "PENDING",
    data: r.updatedAt,
    itens: itensNaOrdem(rodada.perguntas, r),
    comentario: r.comment,
  }));
}

export type AvaliacaoParaJulgar = RespostaParaJulgar & {
  /** Quem avaliou (a Avaliação não é anônima para a coordenação). */
  autor: string;
  papel: PapelAvaliador;
  /** Média mantida da avaliação anterior ("Manter"), sem notas por pergunta. */
  mantida: RespostaResumo["mantida"];
};

/**
 * Avaliações da rodada para a coordenação julgar, com quem avaliou. Quem optou por não avaliar não
 * entra (não há o que julgar). Da mais antiga para a mais recente.
 */
export async function avaliacoesParaJulgar(rodada: RodadaCompleta): Promise<AvaliacaoParaJulgar[]> {
  const respostas = await respostasDaRodada(rodada);
  return respostas
    .filter((r) => !r.pulou && r.papel !== "RESIDENT")
    .sort((a, b) => a.data.getTime() - b.data.getTime())
    .map((r) => ({
      id: r.id,
      alvo: r.alvo,
      autor: r.respondente,
      papel: r.papel as PapelAvaliador,
      julgamento: r.julgamento ?? "PENDING",
      data: r.data,
      itens: r.itens,
      comentario: r.comentario,
      mantida: r.mantida,
    }));
}

/** Quantas respostas (Feedback ou Avaliação) ainda aguardam julgamento na rodada. */
export async function respostasAguardandoJulgamento(roundId: string): Promise<number> {
  return db.formResponse.count({ where: { roundId, skipped: false, review: "PENDING" } });
}

export type { ResidenteLancamento };
