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
