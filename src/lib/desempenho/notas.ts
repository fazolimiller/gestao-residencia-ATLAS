/**
 * Notas do Histórico (funções puras, sem banco nem sessão).
 *
 * Três dimensões, conforme o MEC: Teórica, Prática e Ético-profissional, de 0 a 10.
 * A Teórica de cada quadrimestre é a média da Prova do Coordenador e da Prova da SBA.
 * A média anual de cada dimensão é a média dos quadrimestres lançados (não há nota final que junte
 * as dimensões).
 */
import { lerNota, quadrimestreDaData, situacaoDoQuadrimestre, type NumeroQuadrimestre } from "./regras";

export type AnoResidente = "R1" | "R2" | "R3";
export const ANOS_RESIDENTE: readonly AnoResidente[] = ["R1", "R2", "R3"];

export type Dimensao = "teorica" | "pratica" | "etica";
export const DIMENSOES: readonly Dimensao[] = ["teorica", "pratica", "etica"];
export const ROTULO_DIMENSAO: Record<Dimensao, string> = {
  teorica: "Teórica",
  pratica: "Prática",
  etica: "Ético-profissional",
};

/** Campos digitados pela coordenação em cada quadrimestre. */
export type CampoNota = "provaCoordenador" | "provaSba" | "pratica" | "etica";
export const CAMPOS_NOTA: readonly CampoNota[] = ["provaCoordenador", "provaSba", "pratica", "etica"];
export const ROTULO_CAMPO: Record<CampoNota, string> = {
  provaCoordenador: "Prova do Coordenador",
  provaSba: "Prova da SBA",
  pratica: "Prática",
  etica: "Ético-profissional",
};

export type NotasDoQuadrimestre = Record<CampoNota, number | null>;

/** Arredonda para duas casas (como a nota é exibida). */
export function arredondar(nota: number): number {
  return Math.round(nota * 100) / 100;
}

/** Teórica = média das duas provas; só existe quando as duas foram lançadas. */
export function notaTeorica(provaCoordenador: number | null, provaSba: number | null): number | null {
  if (provaCoordenador === null || provaSba === null) return null;
  return arredondar((provaCoordenador + provaSba) / 2);
}

/** Nota de cada dimensão no quadrimestre. */
function notasPorDimensao(n: NotasDoQuadrimestre): Record<Dimensao, number | null> {
  return { teorica: notaTeorica(n.provaCoordenador, n.provaSba), pratica: n.pratica, etica: n.etica };
}

/** Média dos valores lançados (ignora os vazios) e quantos entraram nela. */
export function media(valores: (number | null)[]): { media: number | null; quantidade: number } {
  const lancados = valores.filter((v): v is number => v !== null);
  if (lancados.length === 0) return { media: null, quantidade: 0 };
  return { media: arredondar(lancados.reduce((a, b) => a + b, 0) / lancados.length), quantidade: lancados.length };
}

/**
 * Ano do residente (R1, R2 ou R3) em um ano da residência, a partir do ano dele hoje.
 * Ex.: quem é R3 em 2026/2027 era R2 em 2025/2026 e R1 em 2024/2025. Devolve null se,
 * naquele ano, a pessoa ainda não estava (ou já não estaria) na residência.
 */
export function anoDoResidenteEm(
  anoHoje: AnoResidente,
  anoResidenciaAtual: number,
  anoResidenciaAlvo: number,
): AnoResidente | null {
  const indice = ANOS_RESIDENTE.indexOf(anoHoje) + (anoResidenciaAlvo - anoResidenciaAtual);
  return ANOS_RESIDENTE[indice] ?? null;
}

/**
 * Lê as quatro notas digitadas para um residente. Campo vazio = não lançado.
 * Devolve o primeiro campo inválido, se houver.
 */
export function lerNotasDigitadas(
  entrada: Record<CampoNota, string>,
): { ok: NotasDoQuadrimestre } | { erro: CampoNota } {
  const notas = {} as NotasDoQuadrimestre;
  for (const campo of CAMPOS_NOTA) {
    const texto = entrada[campo].trim();
    if (texto === "") {
      notas[campo] = null;
      continue;
    }
    const nota = lerNota(texto);
    if (nota === null) return { erro: campo };
    notas[campo] = nota;
  }
  return { ok: notas };
}

export function semNenhumaNota(n: NotasDoQuadrimestre): boolean {
  return CAMPOS_NOTA.every((c) => n[c] === null);
}

export function mesmasNotas(a: NotasDoQuadrimestre, b: NotasDoQuadrimestre): boolean {
  return CAMPOS_NOTA.every((c) => a[c] === b[c]);
}

/**
 * Quadrimestres em que a coordenação pode lançar notas: do atual para trás, até `anosAnteriores`
 * anos da residência antes do atual (para as notas antigas dos atuais R2 e R3). Quadrimestres
 * futuros ficam de fora. Ordem: o mais recente primeiro.
 */
export function quadrimestresLancaveis(
  hoje: string,
  anosAnteriores: number,
): { anoResidencia: number; numero: NumeroQuadrimestre }[] {
  const atual = quadrimestreDaData(hoje).anoInicio;
  const lista: { anoResidencia: number; numero: NumeroQuadrimestre }[] = [];
  for (let ano = atual; ano >= atual - anosAnteriores; ano--) {
    for (const numero of [3, 2, 1] as const) {
      if (situacaoDoQuadrimestre(ano, numero, hoje).situacao !== "futuro") lista.push({ anoResidencia: ano, numero });
    }
  }
  return lista;
}

/** "2026-3" ⇄ { anoResidencia: 2026, numero: 3 } (identifica o quadrimestre na URL). */
export function chaveQuadrimestre(anoResidencia: number, numero: NumeroQuadrimestre): string {
  return `${anoResidencia}-${numero}`;
}

export function lerChaveQuadrimestre(chave: string): { anoResidencia: number; numero: NumeroQuadrimestre } | null {
  const m = /^(\d{4})-([123])$/.exec(chave);
  return m ? { anoResidencia: Number(m[1]), numero: Number(m[2]) as NumeroQuadrimestre } : null;
}

// ---------------------------------------------------------------------------
// Montagem do Histórico (abas R1, R2 e R3)
// ---------------------------------------------------------------------------

export type LancamentoHistorico = {
  anoResidente: AnoResidente;
  anoResidencia: number;
  quadrimestre: NumeroQuadrimestre;
  notas: NotasDoQuadrimestre;
};

export type LinhaQuadrimestre = {
  quadrimestre: NumeroQuadrimestre;
  notas: NotasDoQuadrimestre | null;
  dimensoes: Record<Dimensao, number | null>;
};

export type AbaHistorico = {
  anoResidente: AnoResidente;
  /** Ano da residência em que a pessoa foi esse ME (null se ainda não há notas nele). */
  anoResidencia: number | null;
  linhas: LinhaQuadrimestre[];
  /** Média anual de cada dimensão e quantos quadrimestres entraram nela. */
  medias: Record<Dimensao, { media: number | null; quantidade: number }>;
};

const SEM_NOTA: Record<Dimensao, number | null> = { teorica: null, pratica: null, etica: null };

/** Monta as três abas do Histórico a partir dos lançamentos de um residente. */
export function montarHistorico(lancamentos: LancamentoHistorico[]): AbaHistorico[] {
  return ANOS_RESIDENTE.map((anoResidente) => {
    const doAno = lancamentos.filter((l) => l.anoResidente === anoResidente);
    // Um residente não repete o ano; se houvesse lançamentos em dois anos, vale o mais recente.
    const anoResidencia = doAno.length ? Math.max(...doAno.map((l) => l.anoResidencia)) : null;
    const linhas: LinhaQuadrimestre[] = ([1, 2, 3] as const).map((quadrimestre) => {
      const l = doAno.find((x) => x.anoResidencia === anoResidencia && x.quadrimestre === quadrimestre);
      return l
        ? { quadrimestre, notas: l.notas, dimensoes: notasPorDimensao(l.notas) }
        : { quadrimestre, notas: null, dimensoes: SEM_NOTA };
    });
    const medias = Object.fromEntries(
      DIMENSOES.map((d) => [d, media(linhas.map((linha) => linha.dimensoes[d]))]),
    ) as AbaHistorico["medias"];
    return { anoResidente, anoResidencia, linhas, medias };
  });
}

// ---------------------------------------------------------------------------
// Visão da turma e evolução do residente
// ---------------------------------------------------------------------------

export type Atencao = "ABAIXO_DO_MINIMO" | "NOTA_FALTANDO" | "EM_DIA";
export const ROTULO_ATENCAO: Record<Atencao, string> = {
  ABAIXO_DO_MINIMO: "Abaixo do mínimo",
  NOTA_FALTANDO: "Nota faltando",
  EM_DIA: "Em dia",
};

/**
 * Situação de um residente no ano: abaixo do mínimo se alguma dimensão (de um quadrimestre ou da
 * média) ficou abaixo; nota faltando se um quadrimestre que já terminou (anterior ao atual) tem alguma
 * dimensão sem nota; senão, em dia.
 */
export function atencaoDoResidente(aba: AbaHistorico, quadrimestreAtual: NumeroQuadrimestre, minima: number): Atencao {
  const abaixo = (v: number | null) => v !== null && Math.round(v * 100) < Math.round(minima * 100);
  const valores = [...aba.linhas.flatMap((l) => DIMENSOES.map((d) => l.dimensoes[d])), ...DIMENSOES.map((d) => aba.medias[d].media)];
  if (valores.some(abaixo)) return "ABAIXO_DO_MINIMO";
  const terminados = aba.linhas.filter((l) => l.quadrimestre < quadrimestreAtual);
  if (terminados.some((l) => DIMENSOES.some((d) => l.dimensoes[d] === null))) return "NOTA_FALTANDO";
  return "EM_DIA";
}

/** Variação da dimensão entre os dois últimos quadrimestres com nota no ano (null se houver menos de dois). */
export function variacao(aba: AbaHistorico, d: Dimensao): { valor: number; desde: NumeroQuadrimestre } | null {
  const com = aba.linhas.filter((l) => l.dimensoes[d] !== null);
  if (com.length < 2) return null;
  const [a, b] = com.slice(-2);
  return { valor: arredondar(b.dimensoes[d]! - a.dimensoes[d]!), desde: a.quadrimestre };
}
