import { describe, expect, it } from "vitest";
import {
  anoDaCasa,
  anoNoCiclo,
  cicloDeReferencia,
  fimDoCiclo,
  rotuloDoCiclo,
  cicloDaData,
  fimDoCicloAnterior,
  instanteInicioDoCiclo,
  mudancasDaVirada,
  proximaSituacao,
  resumoDaVirada,
  type ResidenteParaVirada,
} from "@/lib/virada-ano";

describe("ciclo da residência (01/03 a 28 ou 29/02)", () => {
  it("março em diante é o ciclo do ano; janeiro e fevereiro, do ano anterior", () => {
    expect(cicloDaData("2027-03-01")).toBe(2027);
    expect(cicloDaData("2027-12-31")).toBe(2027);
    expect(cicloDaData("2027-02-28")).toBe(2026);
    expect(cicloDaData("2027-01-15")).toBe(2026);
  });

  it("a conclusão é no último dia de fevereiro, inclusive em ano bissexto", () => {
    expect(fimDoCicloAnterior(2027)).toBe("2027-02-28");
    expect(fimDoCicloAnterior(2028)).toBe("2028-02-29");
  });

  it("o ciclo começa à 0h de 01/03 em São Paulo (3h em UTC)", () => {
    expect(instanteInicioDoCiclo(2027).toISOString()).toBe("2027-03-01T03:00:00.000Z");
  });
});

describe("virada", () => {
  it("R1 vira R2, R2 vira R3 e R3 conclui", () => {
    expect(proximaSituacao("R1")).toBe("R2");
    expect(proximaSituacao("R2")).toBe("R3");
    expect(proximaSituacao("R3")).toBe("EGRESSO");
  });

  const antigo = new Date("2026-05-10T12:00:00Z");
  const r = (id: string, ano: ResidenteParaVirada["ano"], inicio: string, criadoEm = antigo): ResidenteParaVirada => ({
    id,
    ano,
    inicio,
    criadoEm,
  });

  it("muda todos os residentes que já estavam no ciclo anterior", () => {
    const m = mudancasDaVirada([r("a", "R1", "2026-03-01"), r("b", "R2", "2025-03-01"), r("c", "R3", "2024-03-01")], 2027);
    expect(m).toEqual([
      { id: "a", de: "R1", para: "R2" },
      { id: "b", de: "R2", para: "R3" },
      { id: "c", de: "R3", para: "EGRESSO" },
    ]);
  });

  it("não mexe em quem entra no próprio ciclo (R1 novo cadastrado em fevereiro, com início em 01/03)", () => {
    const novo = r("n", "R1", "2027-03-01", new Date("2027-02-10T12:00:00Z"));
    expect(mudancasDaVirada([novo], 2027)).toEqual([]);
  });

  it("não mexe em contas criadas depois de o ciclo começar (já cadastradas com o ano certo)", () => {
    const cadastradoDepois = r("d", "R2", "2026-03-01", new Date("2027-03-01T03:00:00Z"));
    const cadastradoAntes = r("e", "R2", "2026-03-01", new Date("2027-03-01T02:59:59Z"));
    expect(mudancasDaVirada([cadastradoDepois, cadastradoAntes], 2027).map((m) => m.id)).toEqual(["e"]);
  });

  it("resumo em português, no singular e no plural", () => {
    const m = mudancasDaVirada([r("a", "R1", "2026-03-01"), r("b", "R1", "2026-03-01"), r("c", "R3", "2024-03-01")], 2027);
    expect(resumoDaVirada(m, 2027)).toBe(
      "Virada do ano 2027/2028 aplicada: 2 R1 passaram a R2, 0 R2 passaram a R3 e 1 R3 concluiu a residência. Confira em Usuários e corrija as exceções.",
    );
  });
});

describe("residente Externo (E)", () => {
  it("não tem ano da residência daqui: fica fora da virada e do Desempenho", () => {
    expect(anoDaCasa("E")).toBeNull();
    expect(anoDaCasa("R1")).toBe("R1");
    expect(anoDaCasa("R3")).toBe("R3");
  });
});

describe("ano do residente em outro ciclo", () => {
  it("o residente de hoje evolui nos ciclos seguintes e sai depois do R3", () => {
    const ref = cicloDeReferencia({ tipo: "RESIDENT", inicio: "2026-03-01", fim: null }, 2026);
    expect(ref).toBe(2026);
    expect(anoNoCiclo("R1", ref, 2026)).toBe("R1");
    expect(anoNoCiclo("R1", ref, 2027)).toBe("R2");
    expect(anoNoCiclo("R1", ref, 2028)).toBe("R3");
    expect(anoNoCiclo("R1", ref, 2029)).toBeNull();
    expect(anoNoCiclo("R1", ref, 2025)).toBeNull();
    expect(anoNoCiclo("R3", ref, 2025)).toBe("R2");
  });

  it("quem repete o ano segue o ano corrigido no cadastro", () => {
    // Entrou em 2025, mas a coordenação o deixou como R1 em 2026.
    const ref = cicloDeReferencia({ tipo: "RESIDENT", inicio: "2025-03-01", fim: null }, 2026);
    expect(anoNoCiclo("R1", ref, 2027)).toBe("R2");
  });

  it("o R1 cadastrado antes de começar vale a partir do ciclo do início", () => {
    const ref = cicloDeReferencia({ tipo: "RESIDENT", inicio: "2027-03-01", fim: null }, 2026);
    expect(ref).toBe(2027);
    expect(anoNoCiclo("R1", ref, 2026)).toBeNull();
    expect(anoNoCiclo("R1", ref, 2027)).toBe("R1");
  });

  it("a matriz é R1 no ciclo em que começa, mesmo depois de o ciclo passar", () => {
    const ref = cicloDeReferencia({ tipo: "PLACEHOLDER", inicio: "2027-03-01", fim: null }, 2028);
    expect(ref).toBe(2027);
    expect(anoNoCiclo("R1", ref, 2028)).toBe("R2");
  });

  it("o egresso era R3 no ciclo em que concluiu", () => {
    const ref = cicloDeReferencia({ tipo: "GRADUATE", inicio: "2024-03-01", fim: "2027-02-28" }, 2027);
    expect(ref).toBe(2026);
    expect(anoNoCiclo("R3", ref, 2026)).toBe("R3");
    expect(anoNoCiclo("R3", ref, 2024)).toBe("R1");
    expect(anoNoCiclo("R3", ref, 2027)).toBeNull();
  });

  it("o Externo é sempre E", () => {
    expect(anoNoCiclo("E", 2026, 2030)).toBe("E");
  });

  it("fim e rótulo do ciclo", () => {
    expect(fimDoCiclo(2027)).toBe("2028-02-29");
    expect(rotuloDoCiclo(2027)).toBe("2027/28");
  });
});
