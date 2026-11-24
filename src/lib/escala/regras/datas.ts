import type { Dia } from "./tipos";

const UM_DIA = 24 * 60 * 60 * 1000;

function paraMs(dia: Dia): number {
  return Date.parse(`${dia}T00:00:00Z`);
}

export function somarDias(dia: Dia, n: number): Dia {
  return new Date(paraMs(dia) + n * UM_DIA).toISOString().slice(0, 10);
}

/** 0 = domingo ... 6 = sábado. */
export function diaDaSemanaNumero(dia: Dia): number {
  return new Date(paraMs(dia)).getUTCDay();
}

export function diasEntre(inicio: Dia, fim: Dia): Dia[] {
  const dias: Dia[] = [];
  for (let d = inicio; d <= fim; d = somarDias(d, 1)) dias.push(d);
  return dias;
}

export function periodosSeSobrepoem(a: { inicio: Dia; fim: Dia }, b: { inicio: Dia; fim: Dia }) {
  return a.inicio <= b.fim && b.inicio <= a.fim;
}

export function dentroDoPeriodo(dia: Dia, p: { inicio: Dia; fim: Dia }) {
  return dia >= p.inicio && dia <= p.fim;
}

/** Dia útil para escalas diárias: segunda a sexta, exceto feriados cadastrados. */
export function ehDiaUtil(dia: Dia, feriados: ReadonlySet<Dia>): boolean {
  const s = diaDaSemanaNumero(dia);
  return s >= 1 && s <= 5 && !feriados.has(dia);
}
