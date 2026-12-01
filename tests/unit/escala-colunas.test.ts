import { describe, expect, it } from "vitest";
import { colunaAplicavel, lerColuna } from "@/lib/escala/regras";

// 2026-12-07 segunda; 2026-12-05 sábado; 2026-12-06 domingo; 2026-12-08 terça (feriado de teste).
const FERIADOS = new Set(["2026-12-08"]);

describe("colunaAplicavel", () => {
  it("escalas diárias só em dia útil", () => {
    expect(colunaAplicavel("LOCAL", "2026-12-07", FERIADOS)).toBe(true);
    expect(colunaAplicavel("LOCAL", "2026-12-05", FERIADOS)).toBe(false);
    expect(colunaAplicavel("LOCAL", "2026-12-08", FERIADOS)).toBe(false);
  });

  it("rotina (7h–13h e 7h–19h) só em sábado e feriado; domingo não tem escala", () => {
    for (const tipo of ["MORNING", "DAY"] as const) {
      expect(colunaAplicavel(tipo, "2026-12-07", FERIADOS)).toBe(false);
      expect(colunaAplicavel(tipo, "2026-12-05", FERIADOS)).toBe(true);
      expect(colunaAplicavel(tipo, "2026-12-08", FERIADOS)).toBe(true);
      expect(colunaAplicavel(tipo, "2026-12-06", FERIADOS)).toBe(false);
    }
    // Feriado no domingo também fica sem escala.
    expect(colunaAplicavel("DAY", "2026-12-06", new Set(["2026-12-06"]))).toBe(false);
  });

  it("noturno vale todos os dias, menos domingo", () => {
    for (const dia of ["2026-12-05", "2026-12-07", "2026-12-08"]) {
      expect(colunaAplicavel("NIGHT", dia, FERIADOS)).toBe(true);
    }
    expect(colunaAplicavel("NIGHT", "2026-12-06", FERIADOS)).toBe(false);
  });
});

describe("lerColuna", () => {
  it("lê plantões e locais", () => {
    expect(lerColuna("NIGHT")).toEqual({ tipo: "NIGHT" });
    expect(lerColuna("MORNING")).toEqual({ tipo: "MORNING" });
    expect(lerColuna("LOCAL:abc")).toEqual({ tipo: "LOCAL", localId: "abc" });
  });

  it("rejeita valores inválidos", () => {
    expect(lerColuna("")).toBeNull();
    expect(lerColuna("LOCAL:")).toBeNull();
    expect(lerColuna("OUTRA")).toBeNull();
  });
});
