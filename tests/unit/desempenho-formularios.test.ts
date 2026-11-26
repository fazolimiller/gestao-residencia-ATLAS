import { describe, expect, it } from "vitest";
import {
  ESCALA_LIKERT,
  mesmoConteudo,
  partesDaDescricao,
  tipoDoSlug,
  validarFormulario,
  type ConteudoFormulario,
} from "@/lib/desempenho/formularios";

const base = {
  titulo: "Feedback ao preceptor",
  instrucoes: "  Avalie de 1 a 5.  ",
  permiteComentario: true,
  perguntas: [
    { titulo: " Supervisão e acessibilidade ", descricao: "Envolvimento do staff.\n\n  Está disponível.  \n" },
    { titulo: "Profissionalismo e ética", descricao: "" },
  ],
};

describe("validação do formulário", () => {
  it("limpa espaços e linhas vazias", () => {
    expect(validarFormulario(base)).toEqual({
      ok: {
        titulo: "Feedback ao preceptor",
        instrucoes: "Avalie de 1 a 5.",
        permiteComentario: true,
        perguntas: [
          { titulo: "Supervisão e acessibilidade", descricao: "Envolvimento do staff.\nEstá disponível." },
          { titulo: "Profissionalismo e ética", descricao: null },
        ],
      },
    });
  });

  it("instruções vazias viram nulas", () => {
    const r = validarFormulario({ ...base, instrucoes: "   " });
    expect("ok" in r && r.ok.instrucoes).toBeNull();
  });

  it("exige título, ao menos uma pergunta e títulos de pergunta válidos e diferentes", () => {
    expect(validarFormulario({ ...base, titulo: "ab" })).toHaveProperty("erro");
    expect(validarFormulario({ ...base, perguntas: [] })).toEqual({ erro: "Inclua pelo menos uma pergunta." });
    expect(validarFormulario({ ...base, perguntas: [{ titulo: " ", descricao: "" }] })).toHaveProperty("erro");
    expect(
      validarFormulario({
        ...base,
        perguntas: [
          { titulo: "Responsabilidade", descricao: "" },
          { titulo: "responsabilidade", descricao: "" },
        ],
      }),
    ).toEqual({ erro: "Há perguntas com o mesmo título." });
  });

  it("limita o número de perguntas", () => {
    const muitas = Array.from({ length: 21 }, (_, i) => ({ titulo: `Pergunta ${i + 1}`, descricao: "" }));
    expect(validarFormulario({ ...base, perguntas: muitas })).toHaveProperty("erro");
  });
});

describe("descrição da pergunta", () => {
  it("a primeira linha é o texto e as demais, os itens (sem marcadores digitados)", () => {
    expect(partesDaDescricao("Avalia a postura.\n- Trata com respeito.\n• Mantém postura ética.")).toEqual({
      texto: "Avalia a postura.",
      itens: ["Trata com respeito.", "Mantém postura ética."],
    });
    expect(partesDaDescricao(null)).toEqual({ texto: null, itens: [] });
  });
});

describe("demais regras", () => {
  it("escala de 1 a 5 com os rótulos combinados", () => {
    expect(ESCALA_LIKERT.map((e) => `${e.valor} ${e.rotulo}`)).toEqual([
      "1 Muito insatisfatório",
      "2 Insatisfatório",
      "3 Regular",
      "4 Bom",
      "5 Excelente",
    ]);
  });

  it("tipo pelo endereço", () => {
    expect(tipoDoSlug("avaliacao")).toBe("EVALUATION");
    expect(tipoDoSlug("feedback")).toBe("FEEDBACK");
    expect(tipoDoSlug("outro")).toBeNull();
  });

  it("compara conteúdos", () => {
    const a: ConteudoFormulario = { titulo: "T", instrucoes: null, permiteComentario: true, perguntas: [{ titulo: "P", descricao: null }] };
    expect(mesmoConteudo(a, { ...a })).toBe(true);
    expect(mesmoConteudo(a, { ...a, permiteComentario: false })).toBe(false);
    expect(mesmoConteudo(a, { ...a, perguntas: [{ titulo: "P", descricao: "x" }] })).toBe(false);
  });
});
