import { describe, expect, it } from "vitest";
import {
  AVISOS_FIXOS,
  AVISO_COMENTARIO,
  ESCALA_FREQUENCIA,
  ESCALA_AVALIACAO,
  aceitaNaoObservei,
  aceitaPerguntaAberta,
  gruposPorSecao,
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
          {
            tipo: "nota",
            titulo: "Supervisão e acessibilidade",
            descricao: "Envolvimento do staff.\nEstá disponível.",
            secao: null,
          },
          { tipo: "nota", titulo: "Profissionalismo e ética", descricao: null, secao: null },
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

  it("aceita perguntas abertas só no Feedback, com pelo menos uma de nota", () => {
    const comAberta = {
      ...base,
      perguntas: [
        { tipo: "nota" as const, titulo: "Ensino", descricao: "" },
        { tipo: "aberta" as const, titulo: "O que faz bem?", descricao: "" },
      ],
    };
    const r = validarFormulario(comAberta, "FEEDBACK");
    expect("ok" in r && r.ok.perguntas.map((p) => p.tipo)).toEqual(["nota", "aberta"]);
    expect(validarFormulario(comAberta, "EVALUATION")).toEqual({
      erro: "Pergunta 2: perguntas abertas só existem no Feedback.",
    });
    expect(
      validarFormulario({ ...base, perguntas: [{ tipo: "aberta", titulo: "O que faz bem?", descricao: "" }] }, "FEEDBACK"),
    ).toEqual({ erro: "Inclua pelo menos uma pergunta de nota." });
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
  it("Avaliação de 1 a 10, com rótulo só nas pontas", () => {
    expect(ESCALA_AVALIACAO.map((e) => e.valor)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(ESCALA_AVALIACAO[0].rotulo).toBe("Muito insatisfatório");
    expect(ESCALA_AVALIACAO[9].rotulo).toBe("Excelente");
    expect(ESCALA_AVALIACAO.slice(1, 9).every((e) => e.rotulo === "")).toBe(true);
  });

  it("seção: limpa espaços, vazia vira nula e tem limite de tamanho", () => {
    const r = validarFormulario({
      ...base,
      perguntas: [
        { titulo: "Aa", descricao: "", secao: "  Avaliação   psicomotora " },
        { titulo: "Bb", descricao: "", secao: "   " },
      ],
    });
    expect("ok" in r && r.ok.perguntas.map((p) => p.secao)).toEqual(["Avaliação psicomotora", null]);
    expect(
      validarFormulario({ ...base, perguntas: [{ titulo: "Abc", descricao: "", secao: "x".repeat(121) }] }),
    ).toHaveProperty("erro");
  });

  it("agrupa perguntas seguidas da mesma seção, mantendo a posição de cada uma", () => {
    const grupos = gruposPorSecao([
      { t: "a", secao: "Psicomotora" },
      { t: "b", secao: "Psicomotora" },
      { t: "c", secao: "Comportamental" },
      { t: "d", secao: null },
    ]);
    expect(grupos.map((g) => [g.secao, g.perguntas.map((p) => `${p.pergunta.t}${p.indice}`)])).toEqual([
      ["Psicomotora", ["a0", "b1"]],
      ["Comportamental", ["c2"]],
      [null, ["d3"]],
    ]);
  });

  it("tipo pelo endereço", () => {
    expect(tipoDoSlug("avaliacao")).toBe("EVALUATION");
    expect(tipoDoSlug("feedback")).toBe("FEEDBACK");
    expect(tipoDoSlug("outro")).toBeNull();
  });

  it("compara conteúdos", () => {
    const a: ConteudoFormulario = { titulo: "T", instrucoes: null, permiteComentario: true, perguntas: [{ tipo: "nota", titulo: "P", descricao: null, secao: null }] };
    expect(mesmoConteudo(a, { ...a })).toBe(true);
    expect(mesmoConteudo(a, { ...a, permiteComentario: false })).toBe(false);
    expect(mesmoConteudo(a, { ...a, perguntas: [{ tipo: "nota", titulo: "P", descricao: "x", secao: null }] })).toBe(false);
    expect(mesmoConteudo(a, { ...a, perguntas: [{ tipo: "aberta", titulo: "P", descricao: null, secao: null }] })).toBe(false);
    expect(mesmoConteudo(a, { ...a, perguntas: [{ tipo: "nota", titulo: "P", descricao: null, secao: "S" }] })).toBe(false);
  });
});

describe("escala e avisos do Feedback", () => {
  it("escala de frequência de Nunca a Sempre, com N/A só no Feedback", () => {
    expect(ESCALA_FREQUENCIA.map((e) => e.rotulo)).toEqual(["Nunca", "Raramente", "Às vezes", "Frequentemente", "Sempre"]);
    expect(aceitaNaoObservei("FEEDBACK")).toBe(true);
    expect(aceitaNaoObservei("EVALUATION")).toBe(false);
    expect(aceitaPerguntaAberta("FEEDBACK")).toBe(true);
    expect(aceitaPerguntaAberta("EVALUATION")).toBe(false);
  });

  it("o aviso do Feedback diz só que o questionário é anônimo", () => {
    expect(AVISOS_FIXOS.FEEDBACK).toEqual(["Este questionário é anônimo."]);
    expect(AVISO_COMENTARIO.EVALUATION).toMatch(/na íntegra/);
    expect(AVISO_COMENTARIO.EVALUATION).toMatch(/anônimo/);
    expect(AVISO_COMENTARIO.FEEDBACK).toBeUndefined();
  });
});
