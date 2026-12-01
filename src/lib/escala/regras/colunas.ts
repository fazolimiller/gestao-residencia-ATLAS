import { diaDaSemanaNumero, ehDiaUtil } from "./datas";
import type { Dia } from "./tipos";

/**
 * Colunas da tela "Escala do mês":
 *  - LOCAL: escalas diárias (Endoscopia, Ambulatório...), só em dia útil;
 *  - MORNING e DAY: rotina de 7h às 13h e de 7h às 19h, só em sábado e feriado (em dia útil, a
 *    rotina é de todos os que não estão escalados em outro lugar);
 *  - NIGHT: plantão noturno 19h às 22h.
 * Domingo não tem escala nenhuma.
 */
export type TipoColuna = "LOCAL" | "MORNING" | "DAY" | "NIGHT";

export function ehDomingo(dia: Dia): boolean {
  return diaDaSemanaNumero(dia) === 0;
}

/** Sábado ou feriado (que não caia no domingo): dias de rotina escalada. */
export function ehDiaDeRotinaEscalada(dia: Dia, feriados: ReadonlySet<Dia>): boolean {
  return !ehDomingo(dia) && !ehDiaUtil(dia, feriados);
}

export function colunaAplicavel(tipo: TipoColuna, dia: Dia, feriados: ReadonlySet<Dia>): boolean {
  switch (tipo) {
    case "LOCAL":
      return ehDiaUtil(dia, feriados);
    case "MORNING":
    case "DAY":
      return ehDiaDeRotinaEscalada(dia, feriados);
    case "NIGHT":
      return !ehDomingo(dia);
  }
}

/** Identificador de coluna usado nos formulários: "LOCAL:<id>", "MORNING", "DAY" ou "NIGHT". */
export function lerColuna(
  valor: string,
): { tipo: "LOCAL"; localId: string } | { tipo: "MORNING" | "DAY" | "NIGHT" } | null {
  if (valor === "MORNING" || valor === "DAY" || valor === "NIGHT") return { tipo: valor };
  if (valor.startsWith("LOCAL:") && valor.length > 6) return { tipo: "LOCAL", localId: valor.slice(6) };
  return null;
}
