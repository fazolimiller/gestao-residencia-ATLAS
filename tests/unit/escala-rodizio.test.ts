import { describe, expect, it } from "vitest";
import { fimPadrao, proximaDataLivre } from "@/lib/escala/regras";

describe("fimPadrao", () => {
  it("o estágio dura 30 dias contando o primeiro", () => {
    expect(fimPadrao("2026-03-01")).toBe("2026-03-30");
    expect(fimPadrao("2026-12-15")).toBe("2027-01-13");
  });
});

describe("proximaDataLivre", () => {
  const periodos = [
    { inicio: "2026-03-01", fim: "2026-03-30" },
    { inicio: "2026-03-31", fim: "2026-04-29" },
  ];

  it("devolve a própria data se estiver livre", () => {
    expect(proximaDataLivre(periodos, "2026-02-10")).toBe("2026-02-10");
    expect(proximaDataLivre(periodos, "2026-04-30")).toBe("2026-04-30");
  });

  it("pula períodos seguidos até o primeiro dia livre", () => {
    expect(proximaDataLivre(periodos, "2026-03-15")).toBe("2026-04-30");
    expect(proximaDataLivre(periodos, "2026-03-01")).toBe("2026-04-30");
  });

  it("sem períodos, devolve a data pedida", () => {
    expect(proximaDataLivre([], "2026-01-01")).toBe("2026-01-01");
  });

  it("lida com períodos sobrepostos", () => {
    const sobrepostos = [
      { inicio: "2026-05-01", fim: "2026-05-20" },
      { inicio: "2026-05-10", fim: "2026-05-31" },
    ];
    expect(proximaDataLivre(sobrepostos, "2026-05-05")).toBe("2026-06-01");
  });
});
