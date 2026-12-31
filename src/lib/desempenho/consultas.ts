import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { anoDaCasa } from "@/lib/virada-ano";
import type { ConteudoFormulario, TipoFormulario } from "./formularios";
import {
  anoDoResidenteEm,
  SEM_RECUPERACAO,
  type AnoResidente,
  type LancamentoHistorico,
  type NotasDoQuadrimestre,
  type Recuperacoes,
} from "./notas";
import {
  ehNumeroQuadrimestre,
  quadrimestreDaData,
  type NumeroQuadrimestre,
  type ParametrosDesempenho,
} from "./regras";

/** Parâmetros digitados e a chave da Prática provisória (Avaliação gera também a nota Prática). */
export type ParametrosGravados = ParametrosDesempenho & { praticaDaAvaliacao: boolean };

/** Valores usados se a linha de parâmetros não existir (a migração já a cria com estes valores). */
const PADRAO: ParametrosGravados = { notaMinima: 7, pesoCoordenador: 10, pesoPreceptor: 1, praticaDaAvaliacao: true };

/** Parâmetros do Desempenho (lidos uma vez por carregamento da página). */
export const obterParametros = cache(async (): Promise<ParametrosGravados> => {
  const linha = await db.performanceSettings.findUnique({ where: { id: "default" } });
  if (!linha) return PADRAO;
  return {
    notaMinima: Number(linha.passingGrade),
    pesoCoordenador: linha.coordinatorWeight,
    pesoPreceptor: linha.preceptorWeight,
    praticaDaAvaliacao: linha.practicalFromEvaluation,
  };
});

/** Residentes ativos com o ano de cadastro (lidos uma vez por carregamento da página). */
const perfisDeResidentesAtivos = cache(() =>
  db.residentProfile.findMany({
    // Externos (ano "E") ficam fora do Desempenho.
    where: { user: { active: true, role: "RESIDENT" }, year: { not: "E" } },
    select: { userId: true, year: true, user: { select: { name: true } } },
  }),
);

// ---------------------------------------------------------------------------
// Histórico de notas
// ---------------------------------------------------------------------------

/** Quantos anos para trás a coordenação pode lançar notas (as notas antigas dos atuais R2 e R3). */
export const ANOS_ANTERIORES_LANCAMENTO = 2;

const paraNumero = (d: { toString(): string } | null) => (d === null ? null : Number(d.toString()));

function notasDoRegistro(r: {
  coordinatorExam: { toString(): string } | null;
  sbaExam: { toString(): string } | null;
  practical: { toString(): string } | null;
  ethical: { toString(): string } | null;
}): NotasDoQuadrimestre {
  return {
    provaCoordenador: paraNumero(r.coordinatorExam),
    provaSba: paraNumero(r.sbaExam),
    pratica: paraNumero(r.practical),
    etica: paraNumero(r.ethical),
  };
}

type Decimal = { toString(): string } | null;

function recuperacoesDoRegistro(r: {
  theoryRecovery: boolean;
  theoryRecoveryGrade: Decimal;
  practicalRecovery: boolean;
  practicalRecoveryGrade: Decimal;
  ethicalRecovery: boolean;
  ethicalRecoveryGrade: Decimal;
}): Recuperacoes {
  const ler = (marcada: boolean, nota: Decimal) => (marcada ? { nota: paraNumero(nota) } : null);
  return {
    teorica: ler(r.theoryRecovery, r.theoryRecoveryGrade),
    pratica: ler(r.practicalRecovery, r.practicalRecoveryGrade),
    etica: ler(r.ethicalRecovery, r.ethicalRecoveryGrade),
  };
}

/** Lançamentos de um residente, para montar o Histórico. O chamador garante quem pode ver. */
export async function lancamentosDoResidente(residenteId: string): Promise<LancamentoHistorico[]> {
  const registros = await db.termGrade.findMany({
    where: { residentId: residenteId },
    include: { term: { select: { academicYear: true, number: true } } },
  });
  return registros
    .filter((r) => ehNumeroQuadrimestre(r.term.number) && anoDaCasa(r.residentYear))
    .map((r) => ({
      anoResidente: anoDaCasa(r.residentYear)!,
      anoResidencia: r.term.academicYear,
      quadrimestre: r.term.number as NumeroQuadrimestre,
      notas: notasDoRegistro(r),
      recuperacoes: recuperacoesDoRegistro(r),
      praticaDaAvaliacao: r.practicalFromEvaluation,
    }));
}

export type ResidenteLancamento = {
  id: string;
  nome: string;
  /** Ano do residente naquele quadrimestre. */
  anoResidente: AnoResidente;
  notas: NotasDoQuadrimestre | null;
  recuperacoes: Recuperacoes;
  /** A Prática lançada veio da Avaliação (provisória). */
  praticaDaAvaliacao: boolean;
};

/**
 * Residentes que recebem notas no quadrimestre: os ativos hoje, com o ano que tinham naquele ano da
 * residência (quem ainda não estava na residência fica de fora). Inclui as notas já lançadas.
 * Sem quadrimestre (`numero` nulo, como no Feedback, que é semestral), vale só o ano da residência.
 */
export async function residentesDoQuadrimestre(
  anoResidencia: number,
  numero: NumeroQuadrimestre | null,
  hoje: string,
): Promise<ResidenteLancamento[]> {
  const anoAtual = quadrimestreDaData(hoje).anoInicio;
  const [perfis, termo] = await Promise.all([
    perfisDeResidentesAtivos(),
    numero === null
      ? null
      : db.academicTerm.findUnique({
          where: { academicYear_number: { academicYear: anoResidencia, number: numero } },
          select: { grades: true },
        }),
  ]);
  const porResidente = new Map((termo?.grades ?? []).map((g) => [g.residentId, g]));

  const lista: ResidenteLancamento[] = [];
  for (const p of perfis) {
    const lancado = porResidente.get(p.userId);
    const anoCadastro = anoDaCasa(p.year);
    if (!anoCadastro) continue;
    const anoResidente = (lancado && anoDaCasa(lancado.residentYear)) ?? anoDoResidenteEm(anoCadastro, anoAtual, anoResidencia);
    if (!anoResidente) continue;
    lista.push({
      id: p.userId,
      nome: p.user.name,
      anoResidente,
      notas: lancado ? notasDoRegistro(lancado) : null,
      recuperacoes: lancado ? recuperacoesDoRegistro(lancado) : SEM_RECUPERACAO,
      praticaDaAvaliacao: lancado?.practicalFromEvaluation ?? false,
    });
  }
  return lista.sort(
    (a, b) => a.anoResidente.localeCompare(b.anoResidente) || a.nome.localeCompare(b.nome, "pt-BR"),
  );
}

// ---------------------------------------------------------------------------
// Formulários versionados
// ---------------------------------------------------------------------------

export type VersaoFormulario = ConteudoFormulario & {
  id: string;
  numero: number;
  publicadaEm: Date | null;
};

const comPerguntas = { questions: { orderBy: { position: "asc" as const } } };

function paraVersao(v: {
  id: string;
  version: number;
  title: string;
  instructions: string | null;
  allowComment: boolean;
  publishedAt: Date | null;
  questions: { kind: "SCALE" | "TEXT"; title: string; description: string | null; section: string | null }[];
}): VersaoFormulario {
  return {
    id: v.id,
    numero: v.version,
    titulo: v.title,
    instrucoes: v.instructions,
    permiteComentario: v.allowComment,
    publicadaEm: v.publishedAt,
    perguntas: v.questions.map((q) => ({
      tipo: q.kind === "TEXT" ? ("aberta" as const) : ("nota" as const),
      titulo: q.title,
      descricao: q.description,
      secao: q.section,
    })),
  };
}

/** Versões de um tipo: publicadas (mais recente primeiro) e o rascunho, se houver. */
export async function versoesDoFormulario(
  tipo: TipoFormulario,
): Promise<{ publicadas: VersaoFormulario[]; rascunho: VersaoFormulario | null }> {
  const versoes = await db.formVersion.findMany({
    where: { kind: tipo },
    include: comPerguntas,
    orderBy: { version: "desc" },
  });
  const todas = versoes.map(paraVersao);
  return {
    publicadas: todas.filter((v) => v.publicadaEm !== null),
    rascunho: todas.find((v) => v.publicadaEm === null) ?? null,
  };
}

/** Lançamentos de todos os residentes num ano da residência (para a visão da turma), por residente. */
export async function lancamentosDaTurma(anoResidencia: number): Promise<Map<string, LancamentoHistorico[]>> {
  const registros = await db.termGrade.findMany({
    where: { term: { academicYear: anoResidencia } },
    include: { term: { select: { academicYear: true, number: true } } },
  });
  const porResidente = new Map<string, LancamentoHistorico[]>();
  for (const r of registros) {
    const anoResidente = anoDaCasa(r.residentYear);
    if (!ehNumeroQuadrimestre(r.term.number) || !anoResidente) continue;
    const lista = porResidente.get(r.residentId) ?? [];
    lista.push({
      anoResidente,
      anoResidencia: r.term.academicYear,
      quadrimestre: r.term.number as NumeroQuadrimestre,
      notas: notasDoRegistro(r),
      recuperacoes: recuperacoesDoRegistro(r),
      praticaDaAvaliacao: r.practicalFromEvaluation,
    });
    porResidente.set(r.residentId, lista);
  }
  return porResidente;
}
