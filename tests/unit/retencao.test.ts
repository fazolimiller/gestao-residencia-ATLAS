import { describe, expect, it } from "vitest";
import { contaExpirou, diaDoLimite, instanteDoLimite, limiteDeRetencao, trabalhoExpirou } from "@/lib/retencao";

describe("limite de retenção", () => {
  it("recua 5 anos a partir de hoje", () => {
    expect(limiteDeRetencao("2031-11-30")).toBe("2026-11-30");
    expect(limiteDeRetencao("2031-01-01")).toBe("2026-01-01");
  });

  it("29/02 vira 28/02 quando o ano de destino não é bissexto", () => {
    expect(limiteDeRetencao("2028-02-29")).toBe("2023-02-28");
    expect(limiteDeRetencao("2032-02-29", 4)).toBe("2028-02-29");
  });

  it("o instante começa à 0h de São Paulo e o dia fica à meia-noite UTC", () => {
    expect(instanteDoLimite("2026-11-30").toISOString()).toBe("2026-11-30T03:00:00.000Z");
    expect(diaDoLimite("2026-11-30").toISOString()).toBe("2026-11-30T00:00:00.000Z");
  });
});

describe("trabalho científico", () => {
  const limite = instanteDoLimite("2026-11-30");
  const antes = new Date("2025-01-10T12:00:00Z");
  const depois = new Date("2027-03-01T12:00:00Z");

  it("expira só sem nenhuma atividade desde o limite", () => {
    expect(trabalhoExpirou({ atualizadoEm: antes, ultimaAtividade: antes, ultimoDocumento: null }, limite)).toBe(true);
    expect(trabalhoExpirou({ atualizadoEm: antes, ultimaAtividade: depois, ultimoDocumento: null }, limite)).toBe(false);
    expect(trabalhoExpirou({ atualizadoEm: antes, ultimaAtividade: antes, ultimoDocumento: depois }, limite)).toBe(false);
    expect(trabalhoExpirou({ atualizadoEm: depois, ultimaAtividade: null, ultimoDocumento: null }, limite)).toBe(false);
  });
});

describe("conta encerrada", () => {
  const limite = instanteDoLimite("2026-11-30");
  const dia = diaDoLimite("2026-11-30");
  const base = { ativa: true, desativadaEm: null, egresso: false, conclusao: null };

  it("conta ativa de residente, preceptor ou coordenador não expira", () => {
    expect(contaExpirou(base, limite, dia)).toBe(false);
  });

  it("conta desativada expira 5 anos depois da desativação", () => {
    expect(contaExpirou({ ...base, ativa: false, desativadaEm: new Date("2026-11-29T12:00:00Z") }, limite, dia)).toBe(true);
    expect(contaExpirou({ ...base, ativa: false, desativadaEm: new Date("2026-12-01T12:00:00Z") }, limite, dia)).toBe(false);
    expect(contaExpirou({ ...base, ativa: false, desativadaEm: null }, limite, dia)).toBe(false);
  });

  it("egresso expira 5 anos depois da conclusão", () => {
    expect(contaExpirou({ ...base, egresso: true, conclusao: new Date("2026-02-28T00:00:00Z") }, limite, dia)).toBe(true);
    expect(contaExpirou({ ...base, egresso: true, conclusao: new Date("2027-02-28T00:00:00Z") }, limite, dia)).toBe(false);
  });
});
