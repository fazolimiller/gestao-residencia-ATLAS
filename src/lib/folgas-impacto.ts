import { ddmm, diasAte } from "@/lib/datas";
/**
 * O que acontece na escala se a coordenação aprovar um pedido de folga. Função pura (sem banco):
 * recebe o que o residente já tem escalado no período e devolve avisos em português.
 * Aprovar não remove nada da escala: plantões e escalas diárias continuam lá e passam a gerar
 * alerta de conflito, até a coordenação ajustar na Escala do mês.
 */

export type DiariaNoPeriodo = {
  /** "aaaa-mm-dd" */
  dia: string;
  local: string;
  /** Mínimo de residentes do local por dia (0 = sem mínimo). */
  cobertura: number;
  /** Quantos residentes estão escalados nesse local e dia, contando o que pediu a folga. */
  escalados: number;
};

export type PlantaoNoPeriodo = { dia: string; tipo: "DAY" | "MORNING" | "NIGHT" };

const NOME_PLANTAO = { DAY: "a rotina (7h–19h)", MORNING: "a rotina (7h–13h)", NIGHT: "o noturno" } as const;

export function avisosAoAprovar(diarias: DiariaNoPeriodo[], plantoes: PlantaoNoPeriodo[]): string[] {
  const avisos: string[] = [];
  for (const d of [...diarias].sort((a, b) => a.dia.localeCompare(b.dia))) {
    const ficam = Math.max(0, d.escalados - 1);
    if (d.cobertura > 0 && ficam < d.cobertura) {
      avisos.push(
        `Se aprovar, ${d.local} em ${ddmm(d.dia)} fica com ${ficam} de ${d.cobertura} residente${d.cobertura > 1 ? "s" : ""}. Escale outra pessoa na Escala do mês.`,
      );
    } else {
      avisos.push(`A escala diária de ${ddmm(d.dia)} (${d.local}) continua com o nome e passa a aparecer como conflito.`);
    }
  }
  for (const p of [...plantoes].sort((a, b) => a.dia.localeCompare(b.dia))) {
    avisos.push(
      `${NOME_PLANTAO[p.tipo].replace(/^./, (c) => c.toUpperCase())} de ${ddmm(p.dia)} continua na escala e passa a aparecer como conflito. Troque na Escala do mês.`,
    );
  }
  return avisos;
}

/** Quantos dias tem o período (inclusive). */
export function diasDoPeriodo(inicio: string, fim: string): number {
  return diasAte(inicio, fim) + 1;
}
