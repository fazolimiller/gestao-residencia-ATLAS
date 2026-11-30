/**
 * Faltas e Atrasos (funções puras, sem banco nem sessão; testadas em desempenho-faltas.test.ts).
 *
 * Preceptores e coordenação registram faltas e atrasos de residentes. O registro do preceptor fica
 * pendente até a coordenação apreciar: aceitar (como justificado ou injustificado) ou recusar, com
 * motivo. O da coordenação já entra aceito. Só os aceitos e injustificados entram nos totais do
 * quadro; os justificados ficam apenas como registro. O residente não vê nada deste módulo.
 */
import { cicloDaData, type AnoResidente } from "@/lib/virada-ano";

export type TipoRegistro = "ABSENCE" | "LATENESS";
export type SituacaoRegistro = "PENDING" | "ACCEPTED" | "REJECTED" | "CANCELLED";

export const ROTULO_TIPO: Record<TipoRegistro, string> = { ABSENCE: "Falta", LATENESS: "Atraso" };

export const ROTULO_SITUACAO_REGISTRO: Record<SituacaoRegistro, string> = {
  PENDING: "Aguardando apreciação",
  ACCEPTED: "Aceito",
  REJECTED: "Recusado",
  CANCELLED: "Cancelado",
};

export const LIMITES_REGISTRO = {
  comentario: 1000,
  motivo: { min: 5, max: 500 },
} as const;

/** Horários de início mais comuns, como atalho no formulário (rotina e diurno às 7h; noturno às 19h). */
export const HORARIOS_PREVISTOS = [
  { hora: "07:00", rotulo: "07:00 (rotina ou diurno)" },
  { hora: "19:00", rotulo: "19:00 (noturno)" },
] as const;

/** "07:15" → 435 (minutos desde 0h). Null se não for um horário válido. */
export function horaParaMinutos(hora: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hora.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/** 435 → "07:15". */
export function minutosParaHora(minutos: number): string {
  return `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;
}

/** Minutos de atraso entre o horário previsto e o de chegada (no mesmo dia). */
export function calcularAtraso(previsto: number, chegada: number): number | { erro: string } {
  if (chegada <= previsto) return { erro: "O horário de chegada deve ser depois do horário previsto." };
  return chegada - previsto;
}

/** Duração legível: "0 min", "45 min", "1h", "3h25". */
export function formatarDuracao(minutos: number): string {
  if (minutos < 60) return `${minutos} min`;
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}

const ANOS: AnoResidente[] = ["R1", "R2", "R3"];

/**
 * Ano que o residente tinha na data do ocorrido, a partir do ano atual: cada virada (01/03) entre a
 * data e hoje recua um ano. Null se a data cair antes do R1 (antes do início da residência).
 */
export function anoNaData(anoAtual: AnoResidente, hojeIso: string, dataIso: string): AnoResidente | null {
  const recuo = cicloDaData(hojeIso) - cicloDaData(dataIso);
  const indice = ANOS.indexOf(anoAtual) - recuo;
  return indice >= 0 ? ANOS[indice] : null;
}

export type DadosRegistro = {
  residenteId: string;
  tipo: TipoRegistro;
  data: string; // aaaa-mm-dd
  previsto: number | null;
  chegada: number | null;
  atraso: number | null;
  comentario: string | null;
  /** Só a coordenação informa; no registro do preceptor fica nulo (decidido na apreciação). */
  justificada: boolean | null;
};

export type EntradaRegistro = {
  residenteId: string;
  tipo: string;
  data: string;
  previsto: string;
  chegada: string;
  comentario: string;
  justificada: string; // "sim" | "nao" | "" (só coordenação)
};

/**
 * Valida o formulário de registro. `hoje` em aaaa-mm-dd (fuso da residência). Na coordenação,
 * escolher entre justificada e injustificada é obrigatório; no preceptor, o campo é ignorado.
 */
export function validarRegistro(
  entrada: EntradaRegistro,
  hoje: string,
  coordenacao: boolean,
): { ok: DadosRegistro } | { erro: string } {
  const residenteId = entrada.residenteId.trim();
  if (!residenteId) return { erro: "Escolha o residente." };
  if (entrada.tipo !== "ABSENCE" && entrada.tipo !== "LATENESS") return { erro: "Escolha entre falta e atraso." };
  const tipo = entrada.tipo;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(entrada.data)) return { erro: "Informe a data." };
  const d = new Date(`${entrada.data}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== entrada.data) return { erro: "Informe uma data válida." };
  if (entrada.data > hoje) return { erro: "A data não pode ser no futuro." };

  let previsto: number | null = null;
  let chegada: number | null = null;
  let atraso: number | null = null;
  if (tipo === "LATENESS") {
    previsto = horaParaMinutos(entrada.previsto);
    if (previsto === null) return { erro: "Informe o horário previsto (hh:mm)." };
    chegada = horaParaMinutos(entrada.chegada);
    if (chegada === null) return { erro: "Informe o horário em que o residente chegou (hh:mm)." };
    const calculado = calcularAtraso(previsto, chegada);
    if (typeof calculado !== "number") return calculado;
    atraso = calculado;
  }

  const comentario = entrada.comentario.trim();
  if (comentario.length > LIMITES_REGISTRO.comentario) {
    return { erro: `O comentário deve ter no máximo ${LIMITES_REGISTRO.comentario} caracteres.` };
  }

  let justificada: boolean | null = null;
  if (coordenacao) {
    if (entrada.justificada !== "sim" && entrada.justificada !== "nao") {
      return { erro: `Indique se ${tipo === "ABSENCE" ? "a falta é justificada" : "o atraso é justificado"} ou não.` };
    }
    justificada = entrada.justificada === "sim";
  }

  return { ok: { residenteId, tipo, data: entrada.data, previsto, chegada, atraso, comentario: comentario || null, justificada } };
}

/** Motivo obrigatório (recusa, edição ou exclusão pela coordenação). */
export function validarMotivo(texto: string, oQue = "o motivo"): { ok: string } | { erro: string } {
  const t = texto.trim();
  if (t.length < LIMITES_REGISTRO.motivo.min) return { erro: `Escreva ${oQue}.` };
  if (t.length > LIMITES_REGISTRO.motivo.max) return { erro: `O motivo deve ter no máximo ${LIMITES_REGISTRO.motivo.max} caracteres.` };
  return { ok: t };
}

type Quem = { id: string; coordenacao: boolean };
type RegistroParaPermissao = { reporterId: string; status: SituacaoRegistro };

/**
 * Quem edita: o preceptor, o próprio registro enquanto pendente; a coordenação, os pendentes e os
 * aceitos (o aceito exige motivo e vai para a auditoria). Recusados e cancelados não mudam.
 */
export function podeEditarRegistro(quem: Quem, r: RegistroParaPermissao): boolean {
  if (quem.coordenacao) return r.status === "PENDING" || r.status === "ACCEPTED";
  return r.status === "PENDING" && r.reporterId === quem.id;
}

/** Quem registrou cancela, enquanto a coordenação não apreciou. */
export function podeCancelarRegistro(quem: Quem, r: RegistroParaPermissao): boolean {
  return r.status === "PENDING" && r.reporterId === quem.id;
}

/** A coordenação exclui um registro aceito (com motivo e auditoria). */
export function podeExcluirRegistro(quem: Quem, r: RegistroParaPermissao): boolean {
  return quem.coordenacao && r.status === "ACCEPTED";
}

/** Entra nos totais do quadro: aceito e não justificado. */
export function contaNoQuadro(r: { status: SituacaoRegistro; justified: boolean | null }): boolean {
  return r.status === "ACCEPTED" && r.justified === false;
}

export type TotaisResidente = { faltas: number; atrasos: number; minutosAtraso: number };

/**
 * Totais por residente (faltas, atrasos e minutos de atraso), só com o que conta no quadro e, se
 * houver filtro, só os registros do ano da residência escolhido (o ano na data do ocorrido).
 */
export function totaisPorResidente(
  registros: readonly {
    residentId: string;
    kind: TipoRegistro;
    status: SituacaoRegistro;
    justified: boolean | null;
    residentYear: AnoResidente;
    lateMinutes: number | null;
  }[],
  ano?: AnoResidente,
): Map<string, TotaisResidente> {
  const totais = new Map<string, TotaisResidente>();
  for (const r of registros) {
    if (!contaNoQuadro(r) || (ano && r.residentYear !== ano)) continue;
    const t = totais.get(r.residentId) ?? { faltas: 0, atrasos: 0, minutosAtraso: 0 };
    if (r.kind === "ABSENCE") t.faltas += 1;
    else {
      t.atrasos += 1;
      t.minutosAtraso += r.lateMinutes ?? 0;
    }
    totais.set(r.residentId, t);
  }
  return totais;
}
