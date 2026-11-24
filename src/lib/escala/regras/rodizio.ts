import { dentroDoPeriodo, somarDias } from "./datas";
import type { Dia } from "./tipos";

/** Estágios e férias duram 30 dias (o primeiro dia conta). */
export const DURACAO_PADRAO_DIAS = 30;

export function fimPadrao(inicio: Dia): Dia {
  return somarDias(inicio, DURACAO_PADRAO_DIAS - 1);
}

/**
 * Primeiro dia, a partir de `aPartirDe`, que não está dentro de nenhum dos períodos.
 * Serve para sugerir o início do próximo estágio logo depois do anterior.
 */
export function proximaDataLivre(periodos: { inicio: Dia; fim: Dia }[], aPartirDe: Dia): Dia {
  let dia = aPartirDe;
  for (let i = 0; i <= periodos.length; i++) {
    const cobrindo = periodos.filter((p) => dentroDoPeriodo(dia, p));
    if (cobrindo.length === 0) return dia;
    dia = somarDias(cobrindo.reduce((maior, p) => (p.fim > maior ? p.fim : maior), cobrindo[0].fim), 1);
  }
  return dia;
}
