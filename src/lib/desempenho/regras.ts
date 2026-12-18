/**
 * Regras do Desempenho (funções puras, sem banco nem sessão).
 *
 * O ano da residência vai de março a fevereiro e tem três quadrimestres:
 * 1º (março a junho), 2º (julho a outubro) e 3º (novembro a fevereiro do ano seguinte).
 * Um ano da residência é identificado pelo ano em que começa (2026 = março/2026 a fevereiro/2027).
 */
import { diasAte } from "@/lib/datas";

export type NumeroQuadrimestre = 1 | 2 | 3;

export const NUMEROS_QUADRIMESTRE: readonly NumeroQuadrimestre[] = [1, 2, 3];

/** Limites aceitos para o ano da residência (iguais à restrição do banco). */
export const ANO_RESIDENCIA_MINIMO = 2000;
export const ANO_RESIDENCIA_MAXIMO = 2100;

/** Quantos anos à frente do atual a coordenação pode cadastrar quadrimestres. */
export const ANOS_A_FRENTE = 5;

/** Limites dos pesos da avaliação (coordenadores e preceptores). */
export const PESO_MINIMO = 1;
export const PESO_MAXIMO = 100;

export function ehNumeroQuadrimestre(valor: unknown): valor is NumeroQuadrimestre {
  return valor === 1 || valor === 2 || valor === 3;
}

/** "1º Quadrimestre". */
export function rotuloQuadrimestre(numero: NumeroQuadrimestre): string {
  return `${numero}º Quadrimestre`;
}

/** "2026/2027". */
export function rotuloAnoResidencia(anoInicio: number): string {
  return `${anoInicio}/${anoInicio + 1}`;
}

function iso(ano: number, mes: number, dia: number): string {
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

function ultimoDiaDoMes(ano: number, mes: number): number {
  // Dia 0 do mês seguinte = último dia deste mês.
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

/** Primeiro e último dia do quadrimestre, como "aaaa-mm-dd". */
export function periodoDoQuadrimestre(
  anoInicio: number,
  numero: NumeroQuadrimestre,
): { inicio: string; fim: string } {
  switch (numero) {
    case 1:
      return { inicio: iso(anoInicio, 3, 1), fim: iso(anoInicio, 6, 30) };
    case 2:
      return { inicio: iso(anoInicio, 7, 1), fim: iso(anoInicio, 10, 31) };
    case 3:
      return { inicio: iso(anoInicio, 11, 1), fim: iso(anoInicio + 1, 2, ultimoDiaDoMes(anoInicio + 1, 2)) };
  }
}

/** Em que quadrimestre (e ano da residência) cai uma data "aaaa-mm-dd". */
export function quadrimestreDaData(data: string): { anoInicio: number; numero: NumeroQuadrimestre } {
  const [ano, mes] = data.split("-").map(Number);
  if (mes <= 2) return { anoInicio: ano - 1, numero: 3 };
  if (mes <= 6) return { anoInicio: ano, numero: 1 };
  if (mes <= 10) return { anoInicio: ano, numero: 2 };
  return { anoInicio: ano, numero: 3 };
}

// ---------------------------------------------------------------------------
// Semestres (só o Feedback): 1º de março a agosto, 2º de setembro a fevereiro do ano seguinte.
// ---------------------------------------------------------------------------

export type NumeroSemestre = 1 | 2;

export const NUMEROS_SEMESTRE: readonly NumeroSemestre[] = [1, 2];

export function ehNumeroSemestre(valor: unknown): valor is NumeroSemestre {
  return valor === 1 || valor === 2;
}

/** "1º Semestre". */
export function rotuloSemestre(numero: NumeroSemestre): string {
  return `${numero}º Semestre`;
}

/** Primeiro e último dia do semestre, como "aaaa-mm-dd". */
export function periodoDoSemestre(anoInicio: number, numero: NumeroSemestre): { inicio: string; fim: string } {
  return numero === 1
    ? { inicio: iso(anoInicio, 3, 1), fim: iso(anoInicio, 8, 31) }
    : { inicio: iso(anoInicio, 9, 1), fim: iso(anoInicio + 1, 2, ultimoDiaDoMes(anoInicio + 1, 2)) };
}

/** Em que semestre (e ano da residência) cai uma data "aaaa-mm-dd". */
export function semestreDaData(data: string): { anoInicio: number; numero: NumeroSemestre } {
  const [ano, mes] = data.split("-").map(Number);
  if (mes <= 2) return { anoInicio: ano - 1, numero: 2 };
  return { anoInicio: ano, numero: mes <= 8 ? 1 : 2 };
}

// ---------------------------------------------------------------------------
// Período de uma rodada: quadrimestre na Avaliação, semestre no Feedback.
// ---------------------------------------------------------------------------

export type TipoRodada = "EVALUATION" | "FEEDBACK";

/** "quadrimestre" (Avaliação) ou "semestre" (Feedback). */
export function nomeDoPeriodo(tipo: TipoRodada): string {
  return tipo === "EVALUATION" ? "quadrimestre" : "semestre";
}

/** Números dos períodos do ano da residência: 1 a 3 na Avaliação, 1 e 2 no Feedback. */
export function numerosDoPeriodo(tipo: TipoRodada): readonly number[] {
  return tipo === "EVALUATION" ? NUMEROS_QUADRIMESTRE : NUMEROS_SEMESTRE;
}

export function ehNumeroDoPeriodo(tipo: TipoRodada, valor: unknown): boolean {
  return tipo === "EVALUATION" ? ehNumeroQuadrimestre(valor) : ehNumeroSemestre(valor);
}

/** "2º Quadrimestre" ou "1º Semestre". */
export function rotuloPeriodo(tipo: TipoRodada, numero: number): string {
  return tipo === "EVALUATION" ? rotuloQuadrimestre(numero as NumeroQuadrimestre) : rotuloSemestre(numero as NumeroSemestre);
}

/** Primeiro e último dia do período da rodada, como "aaaa-mm-dd". */
export function intervaloDoPeriodo(tipo: TipoRodada, anoInicio: number, numero: number): { inicio: string; fim: string } {
  return tipo === "EVALUATION"
    ? periodoDoQuadrimestre(anoInicio, numero as NumeroQuadrimestre)
    : periodoDoSemestre(anoInicio, numero as NumeroSemestre);
}

/** Em que período da rodada (e ano da residência) cai uma data "aaaa-mm-dd". */
export function periodoDaData(tipo: TipoRodada, data: string): { anoInicio: number; numero: number } {
  return tipo === "EVALUATION" ? quadrimestreDaData(data) : semestreDaData(data);
}

/** Chave do período nos formulários ("2026-2"). */
export function chavePeriodo(anoResidencia: number, numero: number): string {
  return `${anoResidencia}-${numero}`;
}

/** Lê a chave do período ("2026-2"), aceitando só os números do tipo da rodada. */
export function lerChavePeriodo(tipo: TipoRodada, chave: string): { anoResidencia: number; numero: number } | null {
  const m = /^(\d{4})-(\d)$/.exec(chave);
  if (!m || !ehNumeroDoPeriodo(tipo, Number(m[2]))) return null;
  return { anoResidencia: Number(m[1]), numero: Number(m[2]) };
}

export type SituacaoQuadrimestre = "encerrado" | "em_andamento" | "futuro";

export const ROTULO_SITUACAO: Record<SituacaoQuadrimestre, string> = {
  encerrado: "Encerrado",
  em_andamento: "Em andamento",
  futuro: "Futuro",
};

const diasEntre = diasAte;

/**
 * Situação do quadrimestre em relação a hoje e, quando em andamento, quantos dias já passaram
 * (contando hoje) e quantos faltam até o último dia.
 */
export function situacaoDoQuadrimestre(
  anoInicio: number,
  numero: NumeroQuadrimestre,
  hoje: string,
): { situacao: SituacaoQuadrimestre; diasTotais: number; diasDecorridos: number; diasRestantes: number } {
  const { inicio, fim } = periodoDoQuadrimestre(anoInicio, numero);
  const diasTotais = diasEntre(inicio, fim) + 1;
  if (hoje < inicio) return { situacao: "futuro", diasTotais, diasDecorridos: 0, diasRestantes: diasTotais };
  if (hoje > fim) return { situacao: "encerrado", diasTotais, diasDecorridos: diasTotais, diasRestantes: 0 };
  const diasDecorridos = diasEntre(inicio, hoje) + 1;
  return { situacao: "em_andamento", diasTotais, diasDecorridos, diasRestantes: diasTotais - diasDecorridos };
}

/**
 * Situação de um formulário do quadrimestre (Avaliação ou Feedback). Os formulários chegam nos
 * passos 3.4 e 3.5; até lá todos aparecem como "Não aberto".
 */
export type SituacaoFormulario = "nao_aberto" | "aberto" | "prazo_vencido" | "finalizado";

export const ROTULO_SITUACAO_FORMULARIO: Record<SituacaoFormulario, string> = {
  nao_aberto: "Não aberto",
  aberto: "Aberto",
  prazo_vencido: "Prazo vencido",
  finalizado: "Finalizado",
};

/** Anos da residência oferecidos ao criar quadrimestres: o atual e os próximos. */
export function anosOferecidos(hoje: string): number[] {
  const atual = quadrimestreDaData(hoje).anoInicio;
  return Array.from({ length: ANOS_A_FRENTE + 1 }, (_, i) => atual + i);
}

/**
 * Lê uma nota de 0 a 10 digitada pela pessoa ("7", "7,5", "7.25"), com até duas casas.
 * Devolve null se não for uma nota válida.
 */
export function lerNota(texto: string): number | null {
  const limpo = texto.trim().replace(",", ".");
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(limpo)) return null;
  const nota = Number(limpo);
  return nota >= 0 && nota <= 10 ? nota : null;
}

/** "7" → "7,00"; "7.5" → "7,50" (nota sempre com duas casas e vírgula). */
export function formatarNota(nota: number): string {
  return nota.toFixed(2).replace(".", ",");
}

/** Nota abaixo do mínimo de aprovação (aparece destacada em vermelho). */
export function abaixoDoMinimo(nota: number, minima: number): boolean {
  // Arredonda para duas casas antes de comparar, como a nota é exibida.
  return Math.round(nota * 100) < Math.round(minima * 100);
}

export type ParametrosDesempenho = {
  notaMinima: number;
  pesoCoordenador: number;
  pesoPreceptor: number;
};

/** Valida os parâmetros digitados pela coordenação. */
export function validarParametros(entrada: {
  notaMinima: string;
  pesoCoordenador: string;
  pesoPreceptor: string;
}): { ok: ParametrosDesempenho } | { erro: string } {
  const notaMinima = lerNota(entrada.notaMinima);
  if (notaMinima === null) return { erro: "Informe a nota mínima entre 0 e 10, com até duas casas decimais." };

  const pesos = [entrada.pesoCoordenador, entrada.pesoPreceptor].map((p) =>
    /^\d{1,3}$/.test(p.trim()) ? Number(p.trim()) : NaN,
  );
  if (pesos.some((p) => !Number.isInteger(p) || p < PESO_MINIMO || p > PESO_MAXIMO)) {
    return { erro: `Os pesos devem ser números inteiros entre ${PESO_MINIMO} e ${PESO_MAXIMO}.` };
  }
  return { ok: { notaMinima, pesoCoordenador: pesos[0], pesoPreceptor: pesos[1] } };
}

/** Por quantos meses o aviso "Feedback finalizado" fica no sino do staff (lido ou não). */
export const MESES_AVISO_FEEDBACK = 6;

/** Fim do aviso: o mesmo dia, `meses` depois (ou o último dia do mês, se ele não tiver esse dia). */
export function fimDoAvisoFeedback(finalizadoEm: Date, meses = MESES_AVISO_FEEDBACK): Date {
  const fim = new Date(finalizadoEm);
  const dia = fim.getUTCDate();
  fim.setUTCDate(1);
  fim.setUTCMonth(fim.getUTCMonth() + meses);
  const ultimoDia = new Date(Date.UTC(fim.getUTCFullYear(), fim.getUTCMonth() + 1, 0)).getUTCDate();
  fim.setUTCDate(Math.min(dia, ultimoDia));
  return fim;
}
