import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { gerarPdfEscala, type DadosEscalaPdf } from "@/lib/escala/pdf";

function dados(qtdDias: number, extra: Partial<DadosEscalaPdf> = {}): DadosEscalaPdf {
  return {
    titulo: "Escala de dezembro de 2026",
    colunas: ["Ambulatório", "Endoscopia", "Diurno 7h–19h", "Noturno 19h–22h"],
    geradoEm: "24/11/26, 17:00",
    temRascunho: false,
    linhas: Array.from({ length: qtdDias }, (_, i) => ({
      dia: `${String(i + 1).padStart(2, "0")}/12`,
      semana: ["ter", "qua", "qui", "sex", "sáb", "dom", "seg"][i % 7],
      feriado: i === 24 ? "Natal" : undefined,
      naoUtil: i % 7 >= 4,
      folga: i % 3 === 0 ? { manha: ["Residente R1 1", "Residente R2 3"], tarde: ["Residente R2 3"] } : { manha: [], tarde: [] },
      celulas: [["Residente R3 4"], ["Residente R1 2", "Residente R2 5"], i % 7 >= 4 ? ["Residente R1 6"] : [], ["Residente R2 1"]],
    })),
    ...extra,
  };
}

describe("gerarPdfEscala", () => {
  it("gera um PDF válido com acentos, feriado e várias páginas", async () => {
    const bytes = await gerarPdfEscala(dados(31));
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");

    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(1); // 31 linhas não cabem em uma página
    expect(doc.getTitle()).toBe("Escala de dezembro de 2026");
  });

  it("não quebra com mês sem dados nem com nomes muito longos ou caracteres fora da codificação", async () => {
    const vazio = await gerarPdfEscala(dados(0));
    expect((await PDFDocument.load(vazio)).getPageCount()).toBe(1);

    const estranho = dados(1, {
      linhas: [
        {
          dia: "01/12",
          semana: "ter",
          naoUtil: false,
          folga: { manha: ["Nome Muito Muito Muito Longo De Um Residente Fictício Com Vários Sobrenomes"], tarde: [] },
          celulas: [["Ana ✓ 日本"], [], [], []],
        },
      ],
      temRascunho: true,
    });
    const bytes = await gerarPdfEscala(estranho);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
  });
});
