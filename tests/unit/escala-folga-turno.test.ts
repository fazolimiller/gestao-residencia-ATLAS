import { describe, expect, it } from "vitest";
import { ehColunaFolga, folgaCobreTurno, turnoAoRemover, turnosConflitam } from "@/lib/escala/folga-turno";

describe("turno da folga", () => {
  it("folga do dia inteiro aparece nas duas colunas; a de meio turno, só na sua", () => {
    expect(folgaCobreTurno("FULL", "MORNING")).toBe(true);
    expect(folgaCobreTurno("FULL", "AFTERNOON")).toBe(true);
    expect(folgaCobreTurno("MORNING", "MORNING")).toBe(true);
    expect(folgaCobreTurno("MORNING", "AFTERNOON")).toBe(false);
  });

  it("manhã e tarde do mesmo dia não conflitam; o resto conflita", () => {
    expect(turnosConflitam("MORNING", "AFTERNOON")).toBe(false);
    expect(turnosConflitam("MORNING", "MORNING")).toBe(true);
    expect(turnosConflitam("FULL", "AFTERNOON")).toBe(true);
    expect(turnosConflitam("AFTERNOON", "FULL")).toBe(true);
  });

  it("tirar de um meio turno a folga do dia inteiro deixa o outro meio turno", () => {
    expect(turnoAoRemover("FULL", "MORNING")).toBe("AFTERNOON");
    expect(turnoAoRemover("FULL", "AFTERNOON")).toBe("MORNING");
    expect(turnoAoRemover("MORNING", "MORNING")).toBeNull();
  });

  it("reconhece as colunas de folga", () => {
    expect(ehColunaFolga("FOLGA_MANHA")).toBe(true);
    expect(ehColunaFolga("FOLGA")).toBe(true);
    expect(ehColunaFolga("NIGHT")).toBe(false);
    expect(ehColunaFolga("toString")).toBe(false);
  });
});
