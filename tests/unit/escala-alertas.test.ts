import { describe, expect, it } from "vitest";
import {
  coberturaDiaria,
  diurnoEmDiaUtil,
  estagiosSobrepostos,
  externoEmPlantaoInterno,
  plantoesEmFerias,
  plantoesEmFolga,
  plantoesSobrepostos,
  type Periodo,
  type PlantaoAtribuido,
} from "@/lib/escala/regras";

function plantao(p: Partial<PlantaoAtribuido> & { atribuicaoId: string }): PlantaoAtribuido {
  return {
    plantaoId: `p-${p.atribuicaoId}`,
    residenteId: "r1",
    data: "2026-12-05",
    tipo: "DAY",
    localInterno: true,
    ...p,
  };
}

function periodo(p: Partial<Periodo> & { id: string }): Periodo {
  return {
    residenteId: "r1",
    tipo: "ESTAGIO",
    externo: false,
    inicio: "2026-12-01",
    fim: "2026-12-30",
    ...p,
  };
}

describe("plantoesSobrepostos", () => {
  it("avisa quando o mesmo residente tem dois plantões do mesmo tipo no dia", () => {
    const alertas = plantoesSobrepostos([
      plantao({ atribuicaoId: "a1", plantaoId: "x", tipo: "NIGHT" }),
      plantao({ atribuicaoId: "a2", plantaoId: "y", tipo: "NIGHT", localInterno: false }),
    ]);
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({ codigo: "PLANTAO_SOBREPOSTO", residenteId: "r1", data: "2026-12-05" });
    expect(alertas[0].referencias.sort()).toEqual(["x", "y"]);
  });

  it("diurno (7h às 19h) seguido de noturno (19h às 22h) não se sobrepõe", () => {
    expect(
      plantoesSobrepostos([
        plantao({ atribuicaoId: "a1", tipo: "DAY" }),
        plantao({ atribuicaoId: "a2", tipo: "NIGHT" }),
      ]),
    ).toEqual([]);
  });

  it("não avisa para residentes ou dias diferentes", () => {
    expect(
      plantoesSobrepostos([
        plantao({ atribuicaoId: "a1" }),
        plantao({ atribuicaoId: "a2", residenteId: "r2" }),
        plantao({ atribuicaoId: "a3", data: "2026-12-06" }),
      ]),
    ).toEqual([]);
  });

});

describe("diurnoEmDiaUtil", () => {
  // 2026-12-07 é segunda-feira; 2026-12-05 é sábado.
  it("avisa plantão diurno em dia útil, que é rotina", () => {
    const alertas = diurnoEmDiaUtil([{ id: "s1", data: "2026-12-07", tipo: "DAY" }], new Set());
    expect(alertas).toEqual([{ codigo: "DIURNO_EM_DIA_UTIL", data: "2026-12-07", referencias: ["s1"] }]);
  });

  it("não avisa em fim de semana nem em feriado", () => {
    expect(diurnoEmDiaUtil([{ id: "s1", data: "2026-12-05", tipo: "DAY" }], new Set())).toEqual([]);
    expect(diurnoEmDiaUtil([{ id: "s2", data: "2026-12-08", tipo: "DAY" }], new Set(["2026-12-08"]))).toEqual([]);
  });

  it("não avisa para noturno em dia útil", () => {
    expect(diurnoEmDiaUtil([{ id: "n", data: "2026-12-07", tipo: "NIGHT" }], new Set())).toEqual([]);
  });
});

describe("plantoesEmFolga", () => {
  const folga = { id: "f1", residenteId: "r1", inicio: "2026-12-04", fim: "2026-12-06" };

  it("avisa plantão dentro de uma folga do residente", () => {
    const alertas = plantoesEmFolga([plantao({ atribuicaoId: "a1" })], [folga]);
    expect(alertas).toHaveLength(1);
    expect(alertas[0].codigo).toBe("PLANTAO_EM_FOLGA");
  });

  it("ignora folga de outro residente e a folga gerada pelo próprio plantão", () => {
    expect(plantoesEmFolga([plantao({ atribuicaoId: "a1" })], [{ ...folga, residenteId: "r2" }])).toEqual([]);
    expect(plantoesEmFolga([plantao({ atribuicaoId: "a1" })], [{ ...folga, atribuicaoOrigemId: "a1" }])).toEqual([]);
  });

});

describe("plantoesEmFerias", () => {
  it("avisa plantão durante as férias", () => {
    const alertas = plantoesEmFerias([plantao({ atribuicaoId: "a1" })], [periodo({ id: "v1", tipo: "FERIAS" })]);
    expect(alertas).toHaveLength(1);
    expect(alertas[0].codigo).toBe("PLANTAO_EM_FERIAS");
  });

  it("não confunde estágio com férias", () => {
    expect(plantoesEmFerias([plantao({ atribuicaoId: "a1" })], [periodo({ id: "e1" })])).toEqual([]);
  });
});

describe("externoEmPlantaoInterno", () => {
  const externo = periodo({ id: "e1", externo: true });

  it("avisa residente em estágio externo escalado em plantão interno", () => {
    const alertas = externoEmPlantaoInterno([plantao({ atribuicaoId: "a1" })], [externo]);
    expect(alertas).toHaveLength(1);
    expect(alertas[0].codigo).toBe("EXTERNO_EM_PLANTAO_INTERNO");
  });

  it("não avisa para plantão em local externo, estágio interno ou fora do período", () => {
    expect(externoEmPlantaoInterno([plantao({ atribuicaoId: "a1", localInterno: false })], [externo])).toEqual([]);
    expect(externoEmPlantaoInterno([plantao({ atribuicaoId: "a1" })], [periodo({ id: "e2" })])).toEqual([]);
    expect(externoEmPlantaoInterno([plantao({ atribuicaoId: "a1", data: "2027-01-10" })], [externo])).toEqual([]);
  });

});

describe("estagiosSobrepostos", () => {
  it("avisa períodos do mesmo residente que se cruzam", () => {
    const alertas = estagiosSobrepostos([
      periodo({ id: "e1", inicio: "2026-12-01", fim: "2026-12-30" }),
      periodo({ id: "e2", inicio: "2026-12-30", fim: "2027-01-28" }),
    ]);
    expect(alertas).toHaveLength(1);
    expect(alertas[0].referencias).toEqual(["e1", "e2"]);
  });

  it("não avisa para períodos consecutivos nem de residentes diferentes", () => {
    expect(
      estagiosSobrepostos([
        periodo({ id: "e1", inicio: "2026-12-01", fim: "2026-12-30" }),
        periodo({ id: "e2", inicio: "2026-12-31", fim: "2027-01-29" }),
        periodo({ id: "e3", residenteId: "r2", inicio: "2026-12-10", fim: "2026-12-20" }),
      ]),
    ).toEqual([]);
  });

  it("considera férias como período", () => {
    const alertas = estagiosSobrepostos([
      periodo({ id: "e1" }),
      periodo({ id: "v1", tipo: "FERIAS", inicio: "2026-12-15", fim: "2027-01-13" }),
    ]);
    expect(alertas).toHaveLength(1);
  });
});

describe("coberturaDiaria", () => {
  const locais = [{ id: "endo", nome: "Endoscopia", exigidos: 1 }];
  // 2026-12-07 é segunda-feira; 2026-12-05 é sábado.
  const base = { inicio: "2026-12-05", fim: "2026-12-09", locais, periodos: [] as Periodo[], feriados: new Set<string>() };

  it("exige cobertura somente em dias úteis", () => {
    const alertas = coberturaDiaria({ ...base, atribuicoes: [] });
    expect(alertas.map((a) => a.data)).toEqual(["2026-12-07", "2026-12-08", "2026-12-09"]);
    expect(alertas.every((a) => a.codigo === "FALTA_COBERTURA" && a.faltam === 1)).toBe(true);
  });

  it("não exige em feriado", () => {
    const alertas = coberturaDiaria({ ...base, feriados: new Set(["2026-12-08"]), atribuicoes: [] });
    expect(alertas.map((a) => a.data)).toEqual(["2026-12-07", "2026-12-09"]);
  });

  it("não avisa quando há residente cobrindo", () => {
    const atribuicoes = ["2026-12-07", "2026-12-08", "2026-12-09"].map((data, i) => ({
      id: `d${i}`,
      data,
      localId: "endo",
      residenteId: "r1",
    }));
    expect(coberturaDiaria({ ...base, atribuicoes })).toEqual([]);
  });

  it("residente em estágio (interno ou externo) ou férias não cobre", () => {
    const atribuicoes = [{ id: "d1", data: "2026-12-07", localId: "endo", residenteId: "r1" }];
    for (const periodoImpeditivo of [
      periodo({ id: "e1", externo: false }),
      periodo({ id: "e2", externo: true }),
      periodo({ id: "v1", tipo: "FERIAS" }),
    ]) {
      const alertas = coberturaDiaria({
        ...base,
        inicio: "2026-12-07",
        fim: "2026-12-07",
        atribuicoes,
        periodos: [periodoImpeditivo],
      });
      expect(alertas.map((a) => a.codigo).sort()).toEqual(["FALTA_COBERTURA", "RESIDENTE_INDISPONIVEL"]);
    }
  });

  it("local sem exigência não gera falta de cobertura", () => {
    const alertas = coberturaDiaria({
      ...base,
      locais: [{ id: "cc", nome: "Centro Cirúrgico", exigidos: 0 }],
      atribuicoes: [],
    });
    expect(alertas).toEqual([]);
  });
});

describe("coberturaDiaria com folgas", () => {
  const locais = [{ id: "endo", nome: "Endoscopia", exigidos: 1 }];

  it("residente de folga não cobre a escala diária", () => {
    // 2026-12-07 é segunda-feira.
    const alertas = coberturaDiaria({
      inicio: "2026-12-07",
      fim: "2026-12-07",
      locais,
      atribuicoes: [{ id: "d1", data: "2026-12-07", localId: "endo", residenteId: "r1" }],
      periodos: [],
      feriados: new Set<string>(),
      folgas: [{ id: "f1", residenteId: "r1", inicio: "2026-12-07", fim: "2026-12-07" }],
    });
    expect(alertas.map((a) => a.codigo).sort()).toEqual(["FALTA_COBERTURA", "RESIDENTE_INDISPONIVEL"]);
  });

  it("folga de outro residente ou de outro dia não atrapalha", () => {
    const alertas = coberturaDiaria({
      inicio: "2026-12-07",
      fim: "2026-12-07",
      locais,
      atribuicoes: [{ id: "d1", data: "2026-12-07", localId: "endo", residenteId: "r1" }],
      periodos: [],
      feriados: new Set<string>(),
      folgas: [
        { id: "f1", residenteId: "r2", inicio: "2026-12-07", fim: "2026-12-07" },
        { id: "f2", residenteId: "r1", inicio: "2026-12-08", fim: "2026-12-08" },
      ],
    });
    expect(alertas).toEqual([]);
  });
});
