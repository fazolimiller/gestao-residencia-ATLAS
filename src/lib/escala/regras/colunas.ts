import { ehDiaUtil } from "./datas";
import type { Dia } from "./tipos";

/**
 * Colunas da tela "Escala do mês":
 *  - LOCAL: escalas diárias (Endoscopia, Ambulatório...), só em dia útil;
 *  - DAY: plantão diurno 7h às 19h, só em sábado, domingo e feriado (em dia útil é rotina);
 *  - NIGHT: plantão noturno 19h às 22h, todos os dias;
 *  - STANDBY: sobreaviso de transplante, todos os dias.
 */
export type TipoColuna = "LOCAL" | "DAY" | "NIGHT" | "STANDBY";

export function colunaAplicavel(tipo: TipoColuna, dia: Dia, feriados: ReadonlySet<Dia>): boolean {
  switch (tipo) {
    case "LOCAL":
      return ehDiaUtil(dia, feriados);
    case "DAY":
      return !ehDiaUtil(dia, feriados);
    case "NIGHT":
    case "STANDBY":
      return true;
  }
}

/** Identificador de coluna usado nos formulários: "LOCAL:<id>", "DAY", "NIGHT" ou "STANDBY". */
export function lerColuna(
  valor: string,
): { tipo: "LOCAL"; localId: string } | { tipo: "DAY" | "NIGHT" | "STANDBY" } | null {
  if (valor === "DAY" || valor === "NIGHT" || valor === "STANDBY") return { tipo: valor };
  if (valor.startsWith("LOCAL:") && valor.length > 6) return { tipo: "LOCAL", localId: valor.slice(6) };
  return null;
}
