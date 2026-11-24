export const FUSO = "America/Sao_Paulo";

/** Formata um instante (UTC no banco) como dd/mm/aaaa no fuso da residência. */
export function formatarData(instante: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(instante);
}
