import { describe, expect, it } from "vitest";
import {
  lerComentario,
  lerNotasLikert,
  notaEticaPonderada,
  progressoRodada,
  likertParaNota,
  escolherAno,
  filtrarRodadas,
  pendenciaDaRodada,
  resultadoFeedback,
  situacaoRodada,
} from "@/lib/desempenho/rodadas";

const PESOS = { pesoCoordenador: 10, pesoPreceptor: 1 };

describe("nota Ético-profissional", () => {
  it("normaliza a escala de 1 a 5 para 0 a 10 (1 → 0; 3 → 5; 5 → 10)", () => {
    expect([1, 2, 3, 4, 5].map(likertParaNota)).toEqual([0, 2.5, 5, 7.5, 10]);
  });

  it("média dos pontos de cada avaliador, normalizada para 0 a 10", () => {
    expect(notaEticaPonderada([{ papel: "PRECEPTOR", notas: [5, 5, 5] }], PESOS)).toEqual({ nota: 10, avaliacoes: 1 });
    expect(notaEticaPonderada([{ papel: "PRECEPTOR", notas: [1, 1] }], PESOS)).toEqual({ nota: 0, avaliacoes: 1 });
    // Média 3,6667 → (3,6667 − 1) × 2,5 = 6,67.
    expect(notaEticaPonderada([{ papel: "PRECEPTOR", notas: [4, 3, 4, 4, 3, 4] }], PESOS).nota).toBe(6.67);
  });

  it("avaliação da coordenação pesa 10 vezes a de um preceptor", () => {
    // Coordenador dá média 5 e dois preceptores dão média 3: (5×10 + 3 + 3) / 12 = 4,6667 → 9,17.
    const r = notaEticaPonderada(
      [
        { papel: "COORDINATOR", notas: [5, 5] },
        { papel: "PRECEPTOR", notas: [3, 3] },
        { papel: "PRECEPTOR", notas: [3, 3] },
      ],
      PESOS,
    );
    expect(r).toEqual({ nota: 9.17, avaliacoes: 3 });
  });

  it("usa os pesos configurados", () => {
    const r = notaEticaPonderada(
      [
        { papel: "COORDINATOR", notas: [5] },
        { papel: "PRECEPTOR", notas: [3] },
      ],
      { pesoCoordenador: 1, pesoPreceptor: 1 },
    );
    expect(r.nota).toBe(7.5);
  });

  it("sem avaliações não há nota", () => {
    expect(notaEticaPonderada([], PESOS)).toEqual({ nota: null, avaliacoes: 0 });
  });
});

describe("situação da rodada", () => {
  it("não aberta, aberta, prazo vencido (continua aberta) e finalizada", () => {
    expect(situacaoRodada(null, "2026-11-26")).toBe("nao_aberto");
    expect(situacaoRodada({ finalizada: false, prazo: "2026-11-26" }, "2026-11-26")).toBe("aberto");
    expect(situacaoRodada({ finalizada: false, prazo: "2026-11-25" }, "2026-11-26")).toBe("prazo_vencido");
    expect(situacaoRodada({ finalizada: true, prazo: "2026-11-25" }, "2026-11-26")).toBe("finalizado");
  });
});

describe("progresso da rodada", () => {
  it("cada respondente responde cada alvo, menos a si mesmo", () => {
    const p = progressoRodada(["c1", "p1"], ["r1", "r2"], [
      { respondente: "c1", alvo: "r1" },
      { respondente: "c1", alvo: "r2" },
      { respondente: "p1", alvo: "r1" },
    ]);
    expect(p).toMatchObject({ esperadas: 4, feitas: 3, completa: false });
    expect(p.faltamPorRespondente.get("c1")).toBe(0);
    expect(p.faltamPorRespondente.get("p1")).toBe(1);
  });

  it("completa quando todas as respostas existem; ninguém avalia a si mesmo", () => {
    const p = progressoRodada(["a", "b"], ["a", "b"], [
      { respondente: "a", alvo: "b" },
      { respondente: "b", alvo: "a" },
    ]);
    expect(p).toMatchObject({ esperadas: 2, feitas: 2, completa: true });
  });

  it("sem ninguém para avaliar não é completa", () => {
    expect(progressoRodada([], ["r1"], []).completa).toBe(false);
  });
});

describe("leitura das respostas", () => {
  it("exige nota de 1 a 5 em todas as perguntas", () => {
    const valores: Record<number, string> = { 1: "5", 2: "3", 3: "1" };
    expect(lerNotasLikert(3, (i) => valores[i])).toEqual({ ok: [5, 3, 1] });
    expect(lerNotasLikert(3, (i) => (i === 2 ? null : "4"))).toEqual({ faltando: 2 });
    expect(lerNotasLikert(1, () => "6")).toEqual({ faltando: 1 });
  });

  it("comentário opcional", () => {
    expect(lerComentario("  ótimo  ")).toBe("ótimo");
    expect(lerComentario("   ")).toBeNull();
    expect(lerComentario(null)).toBeNull();
    expect(lerComentario("x".repeat(2001))).toHaveProperty("erro");
  });
});

describe("resultado do Feedback", () => {
  it("média por pergunta e geral de 0 a 10, ignorando quem não avaliou", () => {
    // Médias de 1 a 5: 4,5; 4; 3,5 (geral 4) → 8,75; 7,5; 6,25 (geral 7,5).
    const r = resultadoFeedback([{ notas: [5, 4, 3] }, { notas: [4, 4, 4] }, { notas: [] }], 3);
    expect(r).toEqual({ medias: [8.75, 7.5, 6.25], geral: 7.5, respostas: 2 });
  });

  it("sem respostas, sem médias", () => {
    expect(resultadoFeedback([], 3)).toEqual({ medias: [null, null, null], geral: null, respostas: 0 });
  });

});

describe("pendência da rodada", () => {
  const base = { tipo: "EVALUATION" as const, rotuloQuadrimestre: "3º Quadrimestre de 2026/2027", prazo: "2026-12-03" };

  it("em dia: aparece com o prazo", () => {
    expect(pendenciaDaRodada({ ...base, faltam: 5 }, "2026-11-26")).toEqual({
      vencida: false,
      mensagem: "Avaliação do 3º Quadrimestre de 2026/2027: 5 residentes para avaliar até 03/12/2026.",
    });
  });

  it("no dia do prazo ainda está em dia; depois, vencida", () => {
    expect(pendenciaDaRodada({ ...base, faltam: 1 }, "2026-12-03")?.vencida).toBe(false);
    expect(pendenciaDaRodada({ ...base, tipo: "FEEDBACK", faltam: 1 }, "2026-12-04")).toEqual({
      vencida: true,
      mensagem: "Feedback do 3º Quadrimestre de 2026/2027: prazo vencido em 03/12/2026. Ainda falta 1 pessoa do staff para avaliar.",
    });
  });

  it("quem já respondeu tudo não tem pendência", () => {
    expect(pendenciaDaRodada({ ...base, faltam: 0 }, "2026-12-10")).toBeNull();
  });
});

describe("seletor de ano e arquivados", () => {
  const r = (anoResidencia: number, arquivada = false) => ({ anoResidencia, arquivadaEm: arquivada ? new Date() : null });

  it("aceita só anos oferecidos na URL", () => {
    expect(escolherAno("2025", [2026, 2025], 2026)).toBe(2025);
    expect(escolherAno("2019", [2026, 2025], 2026)).toBe(2026);
    expect(escolherAno(undefined, [2026], 2026)).toBe(2026);
    expect(escolherAno("abc", [2026], 2026)).toBe(2026);
  });

  it("filtra pelo ano; arquivadas só no filtro Arquivados", () => {
    const lista = [r(2026), r(2026, true), r(2025)];
    expect(filtrarRodadas(lista, { ano: 2026, arquivados: false })).toEqual([lista[0]]);
    expect(filtrarRodadas(lista, { ano: 2026, arquivados: true })).toEqual([lista[1]]);
    expect(filtrarRodadas(lista, { ano: 2025, arquivados: false })).toEqual([lista[2]]);
  });
});
