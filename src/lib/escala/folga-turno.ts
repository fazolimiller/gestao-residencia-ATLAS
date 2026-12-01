/**
 * Turno da folga na escala diária: o dia todo, ou meio período (7h–13h ou 13h–19h).
 * Funções puras, usadas pela Escala do mês, pelo PDF e pelas ações do servidor.
 */

export type TurnoFolga = "FULL" | "MORNING" | "AFTERNOON";
export type MeioTurno = Exclude<TurnoFolga, "FULL">;

export const ROTULO_TURNO_FOLGA: Record<TurnoFolga, string> = {
  FULL: "Dia inteiro",
  MORNING: "7h–13h",
  AFTERNOON: "13h–19h",
};

/** Colunas de folga da Escala do mês (e do formulário de vários dias) e o turno de cada uma. */
export const COLUNAS_FOLGA = {
  FOLGA: "FULL",
  FOLGA_MANHA: "MORNING",
  FOLGA_TARDE: "AFTERNOON",
} as const satisfies Record<string, TurnoFolga>;

export type ColunaFolga = keyof typeof COLUNAS_FOLGA;

export function ehColunaFolga(coluna: string): coluna is ColunaFolga {
  return Object.hasOwn(COLUNAS_FOLGA, coluna);
}

/** A folga aparece na coluna do meio turno? A do dia inteiro aparece nas duas. */
export function folgaCobreTurno(turno: TurnoFolga, meio: MeioTurno): boolean {
  return turno === "FULL" || turno === meio;
}

/** Duas folgas do mesmo residente em dias que se cruzam só conflitam se os turnos se cruzarem. */
export function turnosConflitam(a: TurnoFolga, b: TurnoFolga): boolean {
  return a === "FULL" || b === "FULL" || a === b;
}

/**
 * O que sobra ao tirar o residente de uma coluna de meio turno: a folga do dia inteiro vira a do
 * outro meio turno; a de meio turno some (`null`).
 */
export function turnoAoRemover(turno: TurnoFolga, meio: MeioTurno): TurnoFolga | null {
  if (turno !== "FULL") return null;
  return meio === "MORNING" ? "AFTERNOON" : "MORNING";
}
