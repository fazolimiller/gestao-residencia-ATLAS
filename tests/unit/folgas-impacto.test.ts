import { describe, expect, it } from "vitest";
import { avisosAoAprovar, diasDoPeriodo } from "@/lib/folgas-impacto";

describe("avisos ao aprovar uma folga", () => {
  it("sem nada escalado, não há aviso", () => {
    expect(avisosAoAprovar([], [])).toEqual([]);
  });

  it("escala diária abaixo do mínimo avisa quantos ficam", () => {
    const avisos = avisosAoAprovar([{ dia: "2026-12-04", local: "Ambulatório", cobertura: 2, escalados: 2 }], []);
    expect(avisos).toEqual(["Se aprovar, Ambulatório em 04/12 fica com 1 de 2 residentes. Escale outra pessoa na Escala do mês."]);
  });

  it("escala diária que continua coberta só avisa o conflito", () => {
    const avisos = avisosAoAprovar([{ dia: "2026-12-04", local: "Endoscopia", cobertura: 1, escalados: 2 }], []);
    expect(avisos[0]).toContain("continua com o nome");
  });

  it("plantões no período ficam como conflito, em ordem de data", () => {
    const avisos = avisosAoAprovar([], [
      { dia: "2026-12-11", tipo: "DAY" },
      { dia: "2026-12-10", tipo: "NIGHT" },
    ]);
    expect(avisos).toHaveLength(2);
    expect(avisos[0]).toMatch(/^O noturno de 10\/12/);
    expect(avisos[1]).toMatch(/^A rotina \(7h–19h\) de 11\/12/);
  });

  it("conta os dias do período, inclusive", () => {
    expect(diasDoPeriodo("2026-12-10", "2026-12-10")).toBe(1);
    expect(diasDoPeriodo("2026-12-30", "2027-01-02")).toBe(4);
  });
});
