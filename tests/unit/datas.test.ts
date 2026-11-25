import { describe, expect, it } from "vitest";
import { brParaIso, formatarData, isoParaBr, mascararDataBr } from "@/lib/datas";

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
