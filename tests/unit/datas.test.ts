import { describe, expect, it } from "vitest";
import { formatarData } from "@/lib/datas";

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
