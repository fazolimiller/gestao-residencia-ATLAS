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

/** Dias da semana (índice 0 = domingo), abreviados e por extenso. */
export const SEMANA_CURTA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"] as const;
export const SEMANA_NOME = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"] as const;

/** Nome completo do dia da semana: "segunda-feira", "sábado". */
export function nomeDoDiaCompleto(indice: number): string {
  return indice >= 1 && indice <= 5 ? `${SEMANA_NOME[indice]}-feira` : SEMANA_NOME[indice];
}

/** Dias de calendário de `de` até `ate` ("aaaa-mm-dd"); negativo se `ate` vem antes. */
export function diasAte(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);
}

/** "aaaa-mm-dd" para "dd/mm". */
export function ddmm(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

/**
 * Prazo em linguagem simples a partir de quantos dias faltam: "vence hoje", "vence em 12 dias",
 * "venceu há 3 dias". O tom é "vencido" quando já passou e "perto" até 30 dias.
 */
export function textoPrazo(diasRestantes: number): { texto: string; tom: "normal" | "perto" | "vencido" } {
  const d = diasRestantes;
  if (d < 0) return { texto: `venceu há ${-d} dia${d === -1 ? "" : "s"}`, tom: "vencido" };
  if (d === 0) return { texto: "vence hoje", tom: "perto" };
  return { texto: `vence em ${d} dia${d === 1 ? "" : "s"}`, tom: d <= 30 ? "perto" : "normal" };
}
