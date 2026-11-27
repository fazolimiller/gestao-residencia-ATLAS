import { diaDaSemanaNumero, diasEntre, ehDiaUtil, somarDias } from "@/lib/escala/regras";

/**
 * Minha escala: monta o calendário do mês de um residente e o resumo, a partir do que já foi
 * publicado. Funções puras (sem banco), usadas pela tela e pelo PDF individual.
 */

/** Duração de cada tipo de plantão, conforme o glossário da residência (diurno 7h–19h, noturno 19h–22h). */
export const HORAS_PLANTAO = { DAY: 12, NIGHT: 3 } as const;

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
  plantoes: { dia: string; tipo: "DAY" | "NIGHT" }[];
  folgas: { inicio: string; fim: string }[];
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
      .sort((a, b) => (a.tipo === b.tipo ? 0 : a.tipo === "DAY" ? -1 : 1))
      .map((p) =>
        p.tipo === "DAY"
          ? { tipo: "diurno" as const, rotulo: "Diurno", detalhe: "7h–19h" }
          : { tipo: "noturno" as const, rotulo: "Noturno", detalhe: "19h–22h" },
      ),
    // Uma folga por dia basta, mesmo que dois registros cubram o mesmo dia.
    ...(e.folgas.some((f) => f.inicio <= dia && f.fim >= dia) ? [{ tipo: "folga" as const, rotulo: "Folga" }] : []),
  ];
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
  const diurnos = plantoes.filter((p) => p.tipo === "DAY").length;
  return {
    noturnos,
    diurnos,
    horasNoturno: noturnos * HORAS_PLANTAO.NIGHT,
    horasDiurno: diurnos * HORAS_PLANTAO.DAY,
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
