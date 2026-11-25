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

/**
 * Datas "de calendário" (sem horário), como feriados, ficam no banco como DATE à meia-noite UTC.
 * Formate sempre em UTC para não recuar um dia por causa do fuso.
 */
export function formatarDiaCalendario(dia: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(dia);
}

export function diaDaSemana(dia: Date): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "long" }).format(dia);
}

/** Converte "aaaa-mm-dd" em Date UTC; devolve null se a data não existir. */
export function paraDiaCalendario(texto: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return null;
  const data = new Date(`${texto}T00:00:00Z`);
  return Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== texto ? null : data;
}

/** Hoje no fuso da residência, como "aaaa-mm-dd". */
export function hojeBrasil(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: FUSO });
}

/** Hoje no fuso da residência, como data de calendário (meia-noite UTC). */
export function hojeDia(): Date {
  return new Date(`${hojeBrasil()}T00:00:00Z`);
}
