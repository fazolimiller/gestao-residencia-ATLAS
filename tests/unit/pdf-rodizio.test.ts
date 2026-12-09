import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { faixasDoResidente, gerarPdfRodizio, type DadosRodizioPdf } from "@/lib/escala/pdf-rodizio";

function dados(qtd: number, extra: Partial<DadosRodizioPdf> = {}): DadosRodizioPdf {
  return {
    ano: 2026,
    geradoEm: "02/12/26, 10:00",
    hoje: "2026-12-02",
    legenda: [
      { rotulo: "Ambulatório", cor: "petroleo-claro" },
      { rotulo: "Hospital Conveniado (externo)", cor: "marinho" },
    ],
    residentes: Array.from({ length: qtd }, (_, i) => ({
      nome: `Residente R${(i % 3) + 1} ${i + 1}`,
      ano: `R${(i % 3) + 1}`,
      periodos: [
        { inicio: "2025-11-01", fim: "2026-03-31", rotulo: "Ambulatório", cor: "petroleo-claro" as const },
        { inicio: "2026-04-01", fim: "2026-06-30", rotulo: "Hospital Conveniado", cor: "marinho" as const },
        { inicio: "2026-07-01", fim: "2026-07-30", rotulo: "Férias", cor: "ferias" as const },
      ],
    })),
    ...extra,
  };
}

describe("gerarPdfRodizio", () => {
  it("gera um PDF válido, com título do ano, e quebra em páginas quando há muitos residentes", async () => {
    const um = await PDFDocument.load(await gerarPdfRodizio(dados(9)));
    expect(um.getTitle()).toBe("Quadro de rodízio 2026/27");
    expect(um.getPageCount()).toBe(1);

    const muitos = await PDFDocument.load(await gerarPdfRodizio(dados(60)));
    expect(muitos.getPageCount()).toBeGreaterThan(1);
  });

  it("não quebra sem residentes nem com nomes longos, acentos fora da codificação e ano sem hoje", async () => {
    const vazio = await gerarPdfRodizio(dados(0));
    expect((await PDFDocument.load(vazio)).getPageCount()).toBe(1);

    const estranho = await gerarPdfRodizio(
      dados(1, {
        hoje: "2030-01-01",
        residentes: [
          {
            nome: "Residente com um nome muito, muito comprido mesmo ✓",
            ano: "R1",
            periodos: [{ inicio: "2026-05-10", fim: "2026-05-11", rotulo: "Serviço de nome enorme que não cabe 🙂", cor: "verde" }],
          },
        ],
      }),
    );
    expect(new TextDecoder().decode(estranho.slice(0, 5))).toBe("%PDF-");
  });
});

describe("faixasDoResidente", () => {
  it("põe períodos que se cruzam em faixas diferentes", () => {
    const faixas = faixasDoResidente([
      { inicio: "2026-01-01", fim: "2026-03-31", rotulo: "A", cor: "petroleo" },
      { inicio: "2026-03-01", fim: "2026-04-30", rotulo: "B", cor: "verde" },
      { inicio: "2026-05-01", fim: "2026-06-30", rotulo: "C", cor: "ferias" },
    ]);
    expect(faixas.map((f) => [f.periodo.rotulo, f.faixa])).toEqual([
      ["A", 0],
      ["B", 1],
      ["C", 0],
    ]);
  });
});
