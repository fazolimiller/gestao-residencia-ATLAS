import { describe, expect, it } from "vitest";
import { folgasPlanejadas, somarDias, type RegraFolga } from "@/lib/escala/regras";

const REGRAS: RegraFolga[] = [
  { ano: "ME1", tipoDia: "SATURDAY", dias: 2, ativa: true },
  { ano: "ME1", tipoDia: "NIGHT_SHIFT", dias: 1, ativa: true },
  { ano: "ME2", tipoDia: "SUNDAY", dias: 1, ativa: true },
  { ano: "ME3", tipoDia: "HOLIDAY", dias: 1, ativa: false },
];
const SEM_FERIADOS = new Set<string>();

describe("folgasPlanejadas", () => {
  it("ME1 que trabalha no sábado folga na segunda", () => {
    // 2026-12-05 é sábado.
    expect(folgasPlanejadas({ regras: REGRAS, ano: "ME1", data: "2026-12-05", tipo: "H7_19", feriados: SEM_FERIADOS })).toEqual([
      "2026-12-07",
    ]);
  });

  it("o plantão 7-22h conta como noturno e gera folga", () => {
    // 2026-12-02 é quarta-feira.
    expect(folgasPlanejadas({ regras: REGRAS, ano: "ME1", data: "2026-12-02", tipo: "H7_22", feriados: SEM_FERIADOS })).toEqual([
      "2026-12-03",
    ]);
  });

  it("junta as regras que valem ao mesmo tempo (sábado 7-22h)", () => {
    expect(folgasPlanejadas({ regras: REGRAS, ano: "ME1", data: "2026-12-05", tipo: "H7_22", feriados: SEM_FERIADOS })).toEqual([
      "2026-12-06",
      "2026-12-07",
    ]);
  });

  it("não gera folga sem regra para o ano, em dia comum 7-19h ou em sobreaviso", () => {
    expect(folgasPlanejadas({ regras: REGRAS, ano: "ME3", data: "2026-12-05", tipo: "H7_19", feriados: SEM_FERIADOS })).toEqual([]);
    expect(folgasPlanejadas({ regras: REGRAS, ano: "ME1", data: "2026-12-02", tipo: "H7_19", feriados: SEM_FERIADOS })).toEqual([]);
    expect(folgasPlanejadas({ regras: REGRAS, ano: "ME1", data: "2026-12-05", tipo: "STANDBY", feriados: SEM_FERIADOS })).toEqual([]);
  });

  it("ignora regras desativadas e usa feriados cadastrados", () => {
    const feriados = new Set(["2026-12-25"]);
    expect(folgasPlanejadas({ regras: REGRAS, ano: "ME3", data: "2026-12-25", tipo: "H7_19", feriados })).toEqual([]);
    const ativada = REGRAS.map((r) => (r.ano === "ME3" ? { ...r, ativa: true } : r));
    expect(folgasPlanejadas({ regras: ativada, ano: "ME3", data: "2026-12-25", tipo: "H7_19", feriados })).toEqual([
      "2026-12-26",
    ]);
  });
});

describe("somarDias", () => {
  it("atravessa mês e ano", () => {
    expect(somarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(somarDias("2026-03-01", -1)).toBe("2026-02-28");
  });
});
