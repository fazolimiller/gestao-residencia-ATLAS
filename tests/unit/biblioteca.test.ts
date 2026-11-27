import { describe, expect, it } from "vitest";
import { contarComSubpastas, descendentes } from "@/lib/cientifico/pastas";
import { tipoVisual } from "@/lib/cientifico/arquivos";

const nos = [
  { id: "geral", parentId: null },
  { id: "modelos", parentId: null },
  { id: "tcle", parentId: "modelos" },
  { id: "tcle-ped", parentId: "tcle" },
  { id: "cep", parentId: "modelos" },
];

describe("árvore de pastas", () => {
  it("lista as subpastas em todos os níveis", () => {
    expect(descendentes(nos, "modelos").sort()).toEqual(["cep", "tcle", "tcle-ped"]);
    expect(descendentes(nos, "geral")).toEqual([]);
  });
  it("soma os arquivos das subpastas", () => {
    const diretos = new Map([["geral", 2], ["tcle", 3], ["tcle-ped", 1], ["cep", 4]]);
    const total = contarComSubpastas(nos, diretos);
    expect(total.get("modelos")).toBe(8);
    expect(total.get("tcle")).toBe(4);
    expect(total.get("geral")).toBe(2);
    expect(total.get("cep")).toBe(4);
  });
});

describe("tipoVisual", () => {
  it("usa a extensão do arquivo", () => {
    expect(tipoVisual("FILE", "Projeto.PDF")).toBe("PDF");
    expect(tipoVisual("FILE", "tcle.docx")).toBe("DOC");
    expect(tipoVisual("FILE", "planilha.xls")).toBe("XLS");
    expect(tipoVisual("FILE", "aula.pptx")).toBe("PPT");
    expect(tipoVisual("FILE", "foto.jpeg")).toBe("IMG");
    expect(tipoVisual("FILE", null)).toBe("ARQ");
    expect(tipoVisual("LINK", null)).toBe("LINK");
  });
});
