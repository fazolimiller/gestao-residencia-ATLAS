import { describe, expect, it } from "vitest";
import { diaDoLimite, instanteDoLimite, limiteDeRetencao } from "@/lib/retencao";

describe("limite de retenção", () => {
  it("recua 10 anos a partir de hoje", () => {
    expect(limiteDeRetencao("2036-11-30")).toBe("2026-11-30");
    expect(limiteDeRetencao("2036-01-01")).toBe("2026-01-01");
  });

  it("29/02 vira 28/02 quando o ano de destino não é bissexto", () => {
    expect(limiteDeRetencao("2028-02-29", 5)).toBe("2023-02-28");
    expect(limiteDeRetencao("2032-02-29", 4)).toBe("2028-02-29");
  });

  it("o instante começa à 0h de São Paulo e o dia fica à meia-noite UTC", () => {
    expect(instanteDoLimite("2026-11-30").toISOString()).toBe("2026-11-30T03:00:00.000Z");
    expect(diaDoLimite("2026-11-30").toISOString()).toBe("2026-11-30T00:00:00.000Z");
  });
});
