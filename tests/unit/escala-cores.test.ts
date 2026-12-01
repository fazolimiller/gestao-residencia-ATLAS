import { describe, expect, it } from "vitest";
import { CHAVES_COR, corDoServico, ehCorServico } from "@/lib/escala/cores";

describe("cores do quadro de rodízio", () => {
  it("oferece 10 cores, sem o ouro (reservado às férias)", () => {
    expect(CHAVES_COR).toHaveLength(10);
    expect(CHAVES_COR.some((c) => c.includes("ouro"))).toBe(false);
  });

  it("sem cor escolhida, vale o padrão do tipo", () => {
    expect(corDoServico(null, "INTERNAL")).toBe("petroleo-claro");
    expect(corDoServico(undefined, "EXTERNAL")).toBe("marinho");
  });

  it("usa a cor escolhida e ignora valor desconhecido", () => {
    expect(corDoServico("verde", "INTERNAL")).toBe("verde");
    expect(corDoServico("roxo", "EXTERNAL")).toBe("marinho");
    expect(ehCorServico("constructor")).toBe(false);
  });
});
