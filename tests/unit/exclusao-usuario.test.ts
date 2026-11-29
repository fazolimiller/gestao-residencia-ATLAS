import { describe, expect, it } from "vitest";
import { motivoParaNaoExcluir } from "@/lib/exclusao-usuario";

const zero = { trabalhos: 0, producoes: 0, documentos: 0, ocorrencias: 0 };

describe("motivoParaNaoExcluir", () => {
  it("sem vínculos, a conta pode ser excluída", () => {
    expect(motivoParaNaoExcluir(zero)).toBeUndefined();
  });

  it("um vínculo, no singular", () => {
    const m = motivoParaNaoExcluir({ ...zero, trabalhos: 1 });
    expect(m).toContain("ligada a 1 trabalho científico,");
    expect(m).toContain("Use Desativar");
  });

  it("vários vínculos, no plural e em lista", () => {
    const m = motivoParaNaoExcluir({ trabalhos: 2, producoes: 0, documentos: 1, ocorrencias: 3 });
    expect(m).toContain("ligada a 2 trabalhos científicos, 1 documento da biblioteca e 3 ocorrências,");
  });
});
