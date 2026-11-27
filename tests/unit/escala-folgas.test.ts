import { describe, expect, it } from "vitest";
import { descreverRegra, folgasPlanejadas, planoDeRecalculo, somarDias, type RegraFolga } from "@/lib/escala/regras";

const REGRAS: RegraFolga[] = [
  { ano: "R1", tipoDia: "SATURDAY", dias: 2, ativa: true },
  { ano: "R1", tipoDia: "NIGHT_SHIFT", dias: 1, ativa: true },
  { ano: "R2", tipoDia: "SUNDAY", dias: 1, ativa: true },
  { ano: "R3", tipoDia: "HOLIDAY", dias: 1, ativa: false },
];
const SEM_FERIADOS = new Set<string>();

describe("folgasPlanejadas", () => {
  it("R1 que trabalha no sábado folga na segunda", () => {
    // 2026-12-05 é sábado.
    expect(folgasPlanejadas({ regras: REGRAS, ano: "R1", data: "2026-12-05", tipo: "DAY", feriados: SEM_FERIADOS })).toEqual([
      "2026-12-07",
    ]);
  });

  it("o plantão noturno (19h às 22h) gera folga", () => {
    // 2026-12-02 é quarta-feira.
    expect(folgasPlanejadas({ regras: REGRAS, ano: "R1", data: "2026-12-02", tipo: "NIGHT", feriados: SEM_FERIADOS })).toEqual([
      "2026-12-03",
    ]);
  });

  it("junta as regras que valem ao mesmo tempo (noturno de sábado)", () => {
    expect(folgasPlanejadas({ regras: REGRAS, ano: "R1", data: "2026-12-05", tipo: "NIGHT", feriados: SEM_FERIADOS })).toEqual([
      "2026-12-06",
      "2026-12-07",
    ]);
  });

  it("não gera folga sem regra para o ano, em dia útil comum", () => {
    expect(folgasPlanejadas({ regras: REGRAS, ano: "R3", data: "2026-12-05", tipo: "DAY", feriados: SEM_FERIADOS })).toEqual([]);
    expect(folgasPlanejadas({ regras: REGRAS, ano: "R1", data: "2026-12-02", tipo: "DAY", feriados: SEM_FERIADOS })).toEqual([]);
  });

  it("ignora regras desativadas e usa feriados cadastrados", () => {
    const feriados = new Set(["2026-12-25"]);
    expect(folgasPlanejadas({ regras: REGRAS, ano: "R3", data: "2026-12-25", tipo: "DAY", feriados })).toEqual([]);
    const ativada = REGRAS.map((r) => (r.ano === "R3" ? { ...r, ativa: true } : r));
    expect(folgasPlanejadas({ regras: ativada, ano: "R3", data: "2026-12-25", tipo: "DAY", feriados })).toEqual([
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

describe("descreverRegra", () => {
  it("traduz sábado e domingo para o dia da semana da folga", () => {
    expect(descreverRegra("SATURDAY", 2)).toBe("sábado + 2 → segunda");
    expect(descreverRegra("SUNDAY", 1)).toBe("domingo + 1 → segunda");
    expect(descreverRegra("SATURDAY", 7)).toBe("sábado + 7 → sábado");
  });
  it("feriado e noturno dizem só a distância; 0 é sem folga", () => {
    expect(descreverRegra("HOLIDAY", 1)).toBe("Folga no dia seguinte");
    expect(descreverRegra("NIGHT_SHIFT", 3)).toBe("Folga 3 dias depois");
    expect(descreverRegra("NIGHT_SHIFT", 0)).toBe("Sem folga");
  });
});

describe("planoDeRecalculo (recalcular folgas sem desfazer decisões)", () => {
  const f = (id: string, dia: string, status: "APPROVED" | "CANCELLED", emTroca = false) => ({ id, dia, status, emTroca });

  it("sem decisões: apaga as folgas valendo e recria pela regra", () => {
    expect(planoDeRecalculo([f("a", "2026-11-30", "APPROVED")], ["2026-12-01"])).toEqual({ apagar: ["a"], criar: ["2026-12-01"] });
  });

  it("troca aprovada (folga cancelada) não volta no mesmo dia", () => {
    expect(planoDeRecalculo([f("a", "2026-11-30", "CANCELLED")], ["2026-11-30"])).toEqual({ apagar: [], criar: [] });
  });

  it("troca em análise: a folga original é mantida e não é duplicada", () => {
    expect(planoDeRecalculo([f("a", "2026-11-30", "APPROVED", true)], ["2026-11-30"])).toEqual({ apagar: [], criar: [] });
  });

  it("regra mudou de dia: o dia trocado segue protegido e o novo dia é criado", () => {
    expect(planoDeRecalculo([f("a", "2026-11-30", "CANCELLED"), f("b", "2026-12-02", "APPROVED")], ["2026-12-01"])).toEqual({
      apagar: ["b"],
      criar: ["2026-12-01"],
    });
  });
});
