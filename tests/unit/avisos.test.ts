import { describe, expect, it } from "vitest";
import { avisoDestinadoA, avisoExpirado, rotuloPublico } from "@/lib/avisos";

const todos = { audience: "ALL", targetYear: null, targetRole: null } as const;
const me1 = { audience: "YEAR", targetYear: "ME1", targetRole: null } as const;
const preceptores = { audience: "ROLE", targetYear: null, targetRole: "PRECEPTOR" } as const;

describe("avisoDestinadoA", () => {
  it("aviso para todos chega a qualquer perfil", () => {
    for (const perfil of ["COORDINATOR", "PRECEPTOR", "RESIDENT"] as const) {
      expect(avisoDestinadoA(todos, { perfil, ano: null })).toBe(true);
    }
  });

  it("aviso por ano chega só aos residentes daquele ano", () => {
    expect(avisoDestinadoA(me1, { perfil: "RESIDENT", ano: "ME1" })).toBe(true);
    expect(avisoDestinadoA(me1, { perfil: "RESIDENT", ano: "ME2" })).toBe(false);
    expect(avisoDestinadoA(me1, { perfil: "PRECEPTOR", ano: null })).toBe(false);
    expect(avisoDestinadoA(me1, { perfil: "RESIDENT", ano: null })).toBe(false);
  });

  it("aviso por perfil chega só àquele perfil", () => {
    expect(avisoDestinadoA(preceptores, { perfil: "PRECEPTOR", ano: null })).toBe(true);
    expect(avisoDestinadoA(preceptores, { perfil: "RESIDENT", ano: "ME1" })).toBe(false);
  });
});

describe("avisoExpirado", () => {
  it("expira no fim do dia da data de expiração", () => {
    expect(avisoExpirado("2026-12-10", "2026-12-10")).toBe(false);
    expect(avisoExpirado("2026-12-10", "2026-12-11")).toBe(true);
  });

  it("sem data nunca expira", () => {
    expect(avisoExpirado(null, "2030-01-01")).toBe(false);
  });
});

describe("rotuloPublico", () => {
  it("descreve o público em português", () => {
    expect(rotuloPublico(todos)).toBe("Todos");
    expect(rotuloPublico(me1)).toBe("Residentes ME1");
    expect(rotuloPublico(preceptores)).toBe("Preceptores");
  });
});
