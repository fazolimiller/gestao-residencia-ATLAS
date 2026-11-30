import { describe, expect, it } from "vitest";
import { liberacaoAtiva, validarPrazoLiberacao } from "@/lib/escala/liberacao";

const HOJE = "2026-11-30";

describe("liberação da Escala do mês", () => {
  it("vale até o último dia, inclusive, e não sem prazo", () => {
    expect(liberacaoAtiva("2026-11-30", HOJE)).toBe(true);
    expect(liberacaoAtiva("2026-12-15", HOJE)).toBe(true);
    expect(liberacaoAtiva("2026-11-29", HOJE)).toBe(false);
    expect(liberacaoAtiva(null, HOJE)).toBe(false);
  });

  it("o prazo é obrigatório, não pode ser no passado nem passar de um ano", () => {
    expect(validarPrazoLiberacao("", HOJE)).toHaveProperty("erro");
    expect(validarPrazoLiberacao("2026-02-30", HOJE)).toHaveProperty("erro");
    expect(validarPrazoLiberacao("2026-11-29", HOJE)).toHaveProperty("erro");
    expect(validarPrazoLiberacao("2026-11-30", HOJE)).toEqual({ ok: "2026-11-30" });
    expect(validarPrazoLiberacao("2027-12-01", HOJE)).toEqual({ ok: "2027-12-01" });
    expect(validarPrazoLiberacao("2027-12-02", HOJE)).toHaveProperty("erro");
  });
});
