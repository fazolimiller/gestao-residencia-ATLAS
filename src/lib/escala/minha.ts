import { ROTULO_TURNO_FOLGA, type TurnoFolga } from "@/lib/escala/folga-turno";
import { diaDaSemanaNumero, diasEntre, ehDiaUtil, somarDias } from "@/lib/escala/regras";

/**
 * Minha escala: monta o calendário do mês de um residente e o resumo, a partir do que já foi
 * publicado. Funções puras (sem banco), usadas pela tela e pelo PDF individual.
 */

/** Duração de cada turno escalado: rotina de sábado e feriado (7h–19h ou 7h–13h) e noturno (19h–22h). */
export const HORAS_PLANTAO = { DAY: 12, MORNING: 6, NIGHT: 3 } as const;

export type TipoEvento = "diaria" | "diurno" | "noturno" | "folga";
export type EventoMinha = { tipo: TipoEvento; rotulo: string; detalhe?: string };
export type TipoPeriodo = "INTERNAL" | "EXTERNAL" | "FERIAS";
export type PeriodoMinha = { id: string; rotulo: string; tipo: TipoPeriodo; inicio: string; fim: string };

export type DiaMinha = {
  dia: string;
  foraDoMes: boolean;
  /** Fim de semana ou feriado. */
  naoUtil: boolean;
  feriado?: string;
  hoje: boolean;
  /** Estágio ou férias que cobre o dia; `comeca` marca o primeiro dia do período. */
  periodo?: { rotulo: string; tipo: TipoPeriodo; comeca: boolean };
  eventos: EventoMinha[];
};

export type ResumoMinha = {
  noturnos: number;
  diurnos: number;
  horasNoturno: number;
  horasDiurno: number;
  diasEscalaDiaria: number;
  diasFolga: number;
};

export type EntradaMinha = {
  /** "aaaa-mm" */
  mes: string;
  /** "aaaa-mm-dd" no fuso da residência. */
  hoje: string;
  diarias: { dia: string; local: string }[];
  plantoes: { dia: string; tipo: "DAY" | "MORNING" | "NIGHT" }[];
  /** `turno` ausente = dia inteiro. */
  folgas: { inicio: string; fim: string; turno?: TurnoFolga }[];
  periodos: PeriodoMinha[];
  /** Feriados do intervalo exibido: dia -> nome. */
  feriados: ReadonlyMap<string, string>;
};

/** Primeiro e último dia do mês ("aaaa-mm"). */
export function limitesMes(mes: string): { inicio: string; fim: string } {
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { inicio: `${mes}-01`, fim: `${mes}-${String(ultimo).padStart(2, "0")}` };
}

/** Intervalo do calendário: do domingo antes do dia 1 ao sábado depois do último dia. */
export function intervaloCalendario(mes: string): { inicio: string; fim: string } {
  const { inicio, fim } = limitesMes(mes);
  return {
    inicio: somarDias(inicio, -diaDaSemanaNumero(inicio)),
    fim: somarDias(fim, 6 - diaDaSemanaNumero(fim)),
  };
}

function eventosDoDia(e: EntradaMinha, dia: string): EventoMinha[] {
  return [
    ...e.diarias.filter((d) => d.dia === dia).map((d) => ({ tipo: "diaria" as const, rotulo: d.local, detalhe: "7h–19h" })),
    ...e.plantoes
      .filter((p) => p.dia === dia)
      .sort((a, b) => (a.tipo === b.tipo ? 0 : a.tipo === "NIGHT" ? 1 : -1))
      .map((p) =>
        p.tipo === "NIGHT"
          ? { tipo: "noturno" as const, rotulo: "Noturno", detalhe: "19h–22h" }
          : { tipo: "diurno" as const, rotulo: "Rotina", detalhe: p.tipo === "MORNING" ? "7h–13h" : "7h–19h" },
      ),
    ...folgaDoDia(e, dia),
  ];
}

/** Uma folga por dia basta, mesmo que dois registros cubram o mesmo dia; meio turno vai no detalhe. */
function folgaDoDia(e: EntradaMinha, dia: string): EventoMinha[] {
  const turnos = new Set(e.folgas.filter((f) => f.inicio <= dia && f.fim >= dia).map((f) => f.turno ?? "FULL"));
  if (turnos.size === 0) return [];
  const inteiro = turnos.has("FULL") || (turnos.has("MORNING") && turnos.has("AFTERNOON"));
  return [{ tipo: "folga", rotulo: "Folga", ...(inteiro ? {} : { detalhe: ROTULO_TURNO_FOLGA[[...turnos][0] as TurnoFolga] }) }];
}

/** Calendário do mês em semanas (domingo a sábado). */
export function montarCalendario(e: EntradaMinha): DiaMinha[][] {
  const { inicio: iniMes, fim: fimMes } = limitesMes(e.mes);
  const { inicio, fim } = intervaloCalendario(e.mes);
  const feriadosSet = new Set(e.feriados.keys());
  const dias: DiaMinha[] = diasEntre(inicio, fim).map((dia) => {
    const p = e.periodos.find((x) => x.inicio <= dia && x.fim >= dia);
    return {
      dia,
      foraDoMes: dia < iniMes || dia > fimMes,
      naoUtil: !ehDiaUtil(dia, feriadosSet),
      feriado: e.feriados.get(dia),
      hoje: dia === e.hoje,
      periodo: p ? { rotulo: p.rotulo, tipo: p.tipo, comeca: p.inicio === dia || dia === iniMes } : undefined,
      eventos: eventosDoDia(e, dia),
    };
  });
  const semanas: DiaMinha[][] = [];
  for (let i = 0; i < dias.length; i += 7) semanas.push(dias.slice(i, i + 7));
  return semanas;
}

/** Totais do mês (só os dias do próprio mês). */
export function resumirMes(e: EntradaMinha): ResumoMinha {
  const { inicio, fim } = limitesMes(e.mes);
  const noMes = (dia: string) => dia >= inicio && dia <= fim;
  const plantoes = e.plantoes.filter((p) => noMes(p.dia));
  const noturnos = plantoes.filter((p) => p.tipo === "NIGHT").length;
  // "diurnos": rotinas de sábado e feriado (7h–19h ou 7h–13h).
  const rotinas = plantoes.filter((p) => p.tipo !== "NIGHT");
  return {
    noturnos,
    diurnos: rotinas.length,
    horasNoturno: noturnos * HORAS_PLANTAO.NIGHT,
    horasDiurno: rotinas.reduce((t, p) => t + HORAS_PLANTAO[p.tipo], 0),
    diasEscalaDiaria: new Set(e.diarias.filter((d) => noMes(d.dia)).map((d) => d.dia)).size,
    diasFolga: diasEntre(inicio, fim).filter((dia) => e.folgas.some((f) => f.inicio <= dia && f.fim >= dia)).length,
  };
}

/** Progresso do período atual: "dia X de Y" e quantos dias faltam (contando o de hoje como cumprido). */
export function progressoPeriodo(p: { inicio: string; fim: string }, hoje: string) {
  const total = diasEntre(p.inicio, p.fim).length;
  const decorridos = hoje < p.inicio ? 0 : hoje > p.fim ? total : diasEntre(p.inicio, hoje).length;
  return { dia: decorridos, total, faltam: total - decorridos, fracao: total ? decorridos / total : 0 };
}
