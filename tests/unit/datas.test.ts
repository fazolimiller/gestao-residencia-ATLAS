import { describe, expect, it } from "vitest";
import { brParaIso, ddmm, diasAte, formatarData, isoParaBr, mascararDataBr, nomeDoDiaCompleto, textoPrazo } from "@/lib/datas";

describe("formatarData", () => {
  it("formata em dd/mm/aaaa no fuso de São Paulo", () => {
    expect(formatarData(new Date("2026-03-10T12:00:00Z"))).toBe("10/03/2026");
  });

  it("converte a virada do dia de UTC para o horário local", () => {
    // 01:00 UTC do dia 11 ainda é 22:00 do dia 10 em São Paulo (UTC-3).
    expect(formatarData(new Date("2026-03-11T01:00:00Z"))).toBe("10/03/2026");
  });
});

import { formatarDiaCalendario, paraDiaCalendario } from "@/lib/datas";

describe("datas de calendário", () => {
  it("não recua um dia ao formatar uma data sem horário", () => {
    expect(formatarDiaCalendario(new Date("2026-12-25T00:00:00Z"))).toBe("25/12/2026");
  });

  it("converte aaaa-mm-dd e rejeita datas inexistentes", () => {
    expect(paraDiaCalendario("2026-02-28")?.toISOString()).toBe("2026-02-28T00:00:00.000Z");
    expect(paraDiaCalendario("2026-02-30")).toBeNull();
    expect(paraDiaCalendario("25/12/2026")).toBeNull();
  });
});

describe("datas em dd/mm/aaaa nos campos", () => {
  it("converte entre aaaa-mm-dd e dd/mm/aaaa", () => {
    expect(isoParaBr("2026-11-25")).toBe("25/11/2026");
    expect(isoParaBr("")).toBe("");
    expect(brParaIso("25/11/2026")).toBe("2026-11-25");
  });

  it("recusa datas que não existem ou incompletas", () => {
    expect(brParaIso("31/02/2026")).toBeNull();
    expect(brParaIso("13/13/2026")).toBeNull();
    expect(brParaIso("25/11/26")).toBeNull();
    expect(brParaIso("")).toBeNull();
  });

  it("máscara de digitação coloca as barras e ignora o que não é número", () => {
    expect(mascararDataBr("2")).toBe("2");
    expect(mascararDataBr("251")).toBe("25/1");
    expect(mascararDataBr("25112026")).toBe("25/11/2026");
    expect(mascararDataBr("25/11/2026999")).toBe("25/11/2026");
    expect(mascararDataBr("ab25-11")).toBe("25/11");
  });
});

describe("utilitários de dias", () => {
  it("diferença em dias de calendário e dd/mm", () => {
    expect(diasAte("2026-11-27", "2026-12-15")).toBe(18);
    expect(diasAte("2026-11-27", "2026-11-24")).toBe(-3);
    expect(diasAte("2026-12-30", "2027-01-02")).toBe(3);
    expect(ddmm("2026-11-05")).toBe("05/11");
  });
  it("nome do dia e texto de prazo", () => {
    expect(nomeDoDiaCompleto(1)).toBe("segunda-feira");
    expect(nomeDoDiaCompleto(6)).toBe("sábado");
    expect(textoPrazo(0)).toEqual({ texto: "vence hoje", tom: "perto" });
    expect(textoPrazo(1)).toEqual({ texto: "vence em 1 dia", tom: "perto" });
    expect(textoPrazo(45)).toEqual({ texto: "vence em 45 dias", tom: "normal" });
    expect(textoPrazo(-3)).toEqual({ texto: "venceu há 3 dias", tom: "vencido" });
  });
});
