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

/** "aaaa-mm-dd" para "dd/mm/aaaa" (vazio se não for uma data). */
export function isoParaBr(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

/** "dd/mm/aaaa" para "aaaa-mm-dd"; devolve null se o texto não for uma data que existe. */
export function brParaIso(texto: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto);
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return paraDiaCalendario(iso) ? iso : null;
}

/** Máscara de digitação: mantém só números e coloca as barras (dd/mm/aaaa). */
export function mascararDataBr(digitado: string): string {
  const n = digitado.replace(/\D/g, "").slice(0, 8);
  if (n.length <= 2) return n;
  if (n.length <= 4) return `${n.slice(0, 2)}/${n.slice(2)}`;
  return `${n.slice(0, 2)}/${n.slice(2, 4)}/${n.slice(4)}`;
}
