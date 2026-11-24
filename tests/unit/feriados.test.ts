import { describe, expect, it } from "vitest";
import { domingoDePascoa, feriadosNacionais } from "@/lib/escala/feriados";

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
