import { describe, expect, it } from "vitest";
import { intervaloCalendario, montarCalendario, progressoPeriodo, resumirMes, type EntradaMinha } from "@/lib/escala/minha";

// Dados fictícios. Novembro de 2026 começa num domingo e termina numa segunda.
const base: EntradaMinha = {
  mes: "2026-11",
  hoje: "2026-11-27",
  diarias: [
    { dia: "2026-11-03", local: "Ambulatório" },
    { dia: "2026-11-04", local: "Endoscopia" },
    { dia: "2026-12-01", local: "Ambulatório" }, // fora do mês: não entra no resumo
  ],
  plantoes: [
    { dia: "2026-11-04", tipo: "NIGHT" },
    { dia: "2026-11-07", tipo: "DAY" },
    { dia: "2026-11-07", tipo: "NIGHT" },
  ],
  folgas: [
    { inicio: "2026-11-09", fim: "2026-11-10" },
    { inicio: "2026-11-10", fim: "2026-11-10" }, // sobreposta: o dia conta uma vez
  ],
  periodos: [
    { id: "a", rotulo: "Neuro", tipo: "INTERNAL", inicio: "2026-10-16", fim: "2026-11-14" },
    { id: "b", rotulo: "Pediatria", tipo: "INTERNAL", inicio: "2026-11-15", fim: "2026-12-14" },
  ],
  feriados: new Map([["2026-11-02", "Finados"]]),
};

describe("Minha escala", () => {
  it("o calendário vai do domingo antes do dia 1 ao sábado depois do último dia", () => {
    expect(intervaloCalendario("2026-11")).toEqual({ inicio: "2026-11-01", fim: "2026-12-05" });
    expect(intervaloCalendario("2026-12")).toEqual({ inicio: "2026-11-29", fim: "2027-01-02" });
    const semanas = montarCalendario(base);
    expect(semanas).toHaveLength(5);
    expect(semanas.every((s) => s.length === 7)).toBe(true);
    expect(semanas[4][2]).toMatchObject({ dia: "2026-12-01", foraDoMes: true });
  });

  it("cada dia traz escala diária, plantões (rotina antes do noturno) e uma folga só", () => {
    const dias = montarCalendario(base).flat();
    const dia = (d: string) => dias.find((x) => x.dia === d)!;
    expect(dia("2026-11-04").eventos.map((e) => e.rotulo)).toEqual(["Endoscopia", "Noturno"]);
    expect(dia("2026-11-07").eventos.map((e) => e.rotulo)).toEqual(["Rotina", "Noturno"]);
    expect(dia("2026-11-10").eventos).toEqual([{ tipo: "folga", rotulo: "Folga" }]);
    expect(dia("2026-11-02")).toMatchObject({ feriado: "Finados", naoUtil: true });
    expect(dia("2026-11-27").hoje).toBe(true);
  });

  it("marca o estágio de cada dia e o dia em que ele começa (ou o dia 1 do mês)", () => {
    const dias = montarCalendario(base).flat();
    const dia = (d: string) => dias.find((x) => x.dia === d)!;
    expect(dia("2026-11-01").periodo).toEqual({ rotulo: "Neuro", tipo: "INTERNAL", comeca: true });
    expect(dia("2026-11-02").periodo?.comeca).toBe(false);
    expect(dia("2026-11-15").periodo).toEqual({ rotulo: "Pediatria", tipo: "INTERNAL", comeca: true });
  });

  it("o resumo conta só os dias do mês, com as horas de cada tipo de plantão", () => {
    expect(resumirMes(base)).toEqual({
      noturnos: 2,
      diurnos: 1,
      horasNoturno: 6,
      horasDiurno: 12,
      diasEscalaDiaria: 2,
      diasFolga: 2,
    });
  });

  it("progresso do estágio: dia X de Y e quantos faltam", () => {
    const p = { inicio: "2026-11-15", fim: "2026-12-14" };
    expect(progressoPeriodo(p, "2026-11-27")).toMatchObject({ dia: 13, total: 30, faltam: 17 });
    expect(progressoPeriodo(p, "2026-11-01")).toMatchObject({ dia: 0, faltam: 30 });
    expect(progressoPeriodo(p, "2027-01-01")).toMatchObject({ dia: 30, faltam: 0, fracao: 1 });
  });
});
