import { describe, expect, it } from "vitest";
import { agruparFeriados, avisoEscalaDiariaNoFeriado, diasDoPeriodo, domingoDePascoa, feriadosNacionais } from "@/lib/escala/feriados";

describe("domingoDePascoa", () => {
  it("calcula datas conhecidas", () => {
    expect(domingoDePascoa(2026)).toEqual({ mes: 4, dia: 5 });
    expect(domingoDePascoa(2027)).toEqual({ mes: 3, dia: 28 });
    expect(domingoDePascoa(2025)).toEqual({ mes: 4, dia: 20 });
  });
});

describe("feriadosNacionais", () => {
  it("inclui os feriados móveis de 2026", () => {
    const mapa = new Map(feriadosNacionais(2026).map((f) => [f.nome, f.data]));
    expect(mapa.get("Carnaval (segunda-feira)")).toBe("2026-02-16");
    expect(mapa.get("Carnaval (terça-feira)")).toBe("2026-02-17");
    expect(mapa.get("Sexta-feira Santa")).toBe("2026-04-03");
    expect(mapa.get("Corpus Christi")).toBe("2026-06-04");
  });

  it("inclui os feriados móveis de 2027", () => {
    const mapa = new Map(feriadosNacionais(2027).map((f) => [f.nome, f.data]));
    expect(mapa.get("Sexta-feira Santa")).toBe("2027-03-26");
    expect(mapa.get("Corpus Christi")).toBe("2027-05-27");
  });

  it("devolve 13 feriados em ordem cronológica e sem datas repetidas", () => {
    const lista = feriadosNacionais(2026);
    expect(lista).toHaveLength(13);
    const datas = lista.map((f) => f.data);
    expect([...datas].sort()).toEqual(datas);
    expect(new Set(datas).size).toBe(datas.length);
  });
});

describe("diasDoPeriodo", () => {
  it("devolve um dia só quando não há fim", () => {
    expect(diasDoPeriodo("2026-07-09", "")).toEqual(["2026-07-09"]);
    expect(diasDoPeriodo("2026-07-09", "2026-07-09")).toEqual(["2026-07-09"]);
  });
  it("inclui início e fim e atravessa a virada de mês", () => {
    expect(diasDoPeriodo("2026-06-29", "2026-07-02")).toEqual(["2026-06-29", "2026-06-30", "2026-07-01", "2026-07-02"]);
  });
  it("recusa fim antes do início e período longo demais", () => {
    expect(diasDoPeriodo("2026-07-09", "2026-07-08")).toBeNull();
    expect(diasDoPeriodo("2026-01-01", "2026-03-01")).toBeNull();
    expect(diasDoPeriodo("2026-01-01", "2026-01-31")).toHaveLength(31);
  });
});

describe("agruparFeriados", () => {
  it("junta dias locais seguidos de mesmo nome e mantém os nacionais separados", () => {
    const grupos = agruparFeriados([
      { id: "a", dia: "2026-02-16", nome: "Carnaval (segunda-feira)", origem: "NACIONAL" },
      { id: "b", dia: "2026-02-17", nome: "Carnaval (terça-feira)", origem: "NACIONAL" },
      { id: "c", dia: "2026-07-08", nome: "Festa da cidade", origem: "LOCAL" },
      { id: "d", dia: "2026-07-09", nome: "Festa da cidade", origem: "LOCAL" },
      { id: "e", dia: "2026-07-10", nome: "Festa da cidade", origem: "LOCAL" },
      { id: "f", dia: "2026-07-12", nome: "Festa da cidade", origem: "LOCAL" },
      { id: "g", dia: "2026-07-13", nome: "Outro", origem: "LOCAL" },
    ]);
    expect(grupos.map((g) => [g.ids, g.inicio, g.fim])).toEqual([
      [["a"], "2026-02-16", "2026-02-16"],
      [["b"], "2026-02-17", "2026-02-17"],
      [["c", "d", "e"], "2026-07-08", "2026-07-10"],
      [["f"], "2026-07-12", "2026-07-12"],
      [["g"], "2026-07-13", "2026-07-13"],
    ]);
  });
});

describe("avisoEscalaDiariaNoFeriado", () => {
  it("não avisa quando não há ninguém escalado", () => {
    expect(avisoEscalaDiariaNoFeriado(0, [])).toBeNull();
  });

  it("avisa com um residente", () => {
    expect(avisoEscalaDiariaNoFeriado(1, ["2026-06-04"])).toBe(
      "Há 1 residente escalado na escala diária em 04/06/2026. Retire na Escala do mês.",
    );
  });

  it("lista os dias sem repetir e em ordem", () => {
    expect(avisoEscalaDiariaNoFeriado(3, ["2026-06-05", "2026-06-04", "2026-06-05"])).toBe(
      "Há 3 residentes escalados na escala diária em 04/06/2026, 05/06/2026. Retire na Escala do mês.",
    );
  });
});
