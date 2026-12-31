import { describe, expect, it } from "vitest";
import {
  avaliacaoAnterior,
  mediaDaResposta,
  proximoPendente,
  lerComentario,
  lerNotasAvaliacao,
  notaEticaPonderada,
  progressoRodada,
  likertParaNota,
  escolherAno,
  filtrarRodadas,
  pendenciaDaRodada,
  lerRespostas,
  motivoParaNaoFinalizarFeedback,
  resultadoFeedback,
  resumoJulgamento,
  situacaoRodada,
  avaliacaoParaResidente,
  julgamentoAberto,
  julgamentoAoSalvarAvaliacao,
  motivoParaNaoPublicarNotas,
  formularioDivisivel,
  gravaPratica,
  partesDaMantida,
  separarPorParte,
} from "@/lib/desempenho/rodadas";

const PESOS = { pesoCoordenador: 10, pesoPreceptor: 1 };

describe("Prática provisória (perguntas psicomotoras da Avaliação)", () => {
  const psico = (nota: number | null) => ({ secao: "Avaliação psicomotora", nota });
  const outra = (nota: number | null) => ({ secao: "Avaliação comportamental", nota });

  it("separa as notas: psicomotora gera a Prática; as demais, a Ético-profissional", () => {
    expect(separarPorParte([psico(8), psico(6), outra(9), { secao: null, nota: 10 }, outra(null)])).toEqual({ pratica: [8, 6], etica: [9, 10] });
  });

  it("só divide o formulário que tem perguntas de nota nas duas partes", () => {
    const p = (secao: string | null, tipo: "nota" | "aberta" = "nota") => ({ secao, tipo });
    expect(formularioDivisivel([p("Psicomotor"), p("Ético-profissional")])).toBe(true);
    expect(formularioDivisivel([p("Avaliação comportamental"), p(null)])).toBe(false);
    expect(formularioDivisivel([p("Avaliação psicomotora"), p("Outra", "aberta")])).toBe(false);
  });

  it("média mantida: usa as notas da avaliação original, mesmo mantida mais de uma vez", () => {
    const rodadas: Record<string, { mantidaDe: string | null; itens: { secao: string; nota: number | null }[] }> = {
      q2: { mantidaDe: "q1", itens: [] },
      q1: { mantidaDe: null, itens: [psico(6), outra(9)] },
    };
    expect(partesDaMantida({ media: 7.5, rodadaId: "q2" }, (id) => rodadas[id])).toEqual({ pratica: [6], etica: [9] });
  });

  it("média mantida sem a original: a média geral vale para as duas", () => {
    const geral = { pratica: [7.5], etica: [7.5] };
    expect(partesDaMantida({ media: 7.5, rodadaId: null }, () => undefined)).toEqual(geral);
    expect(partesDaMantida({ media: 7.5, rodadaId: "x" }, () => ({ mantidaDe: "x", itens: [] }))).toEqual(geral);
  });

  it("Prática já lançada só é substituída com confirmação", () => {
    expect(gravaPratica(8, null, false)).toBe(true);
    expect(gravaPratica(8, 6, false)).toBe(false);
    expect(gravaPratica(8, 6, true)).toBe(true);
    expect(gravaPratica(8, 8, true)).toBe(false);
  });
});

describe("nota Ético-profissional", () => {
  it("o Feedback normaliza a escala de 1 a 5 para 0 a 10 (1 → 0; 3 → 5; 5 → 10)", () => {
    expect([1, 2, 3, 4, 5].map(likertParaNota)).toEqual([0, 2.5, 5, 7.5, 10]);
  });

  it("a nota é a média dos pontos (1 a 10), sem conversão", () => {
    expect(notaEticaPonderada([{ papel: "PRECEPTOR", notas: [10, 10, 10] }], PESOS)).toEqual({ nota: 10, avaliacoes: 1 });
    expect(notaEticaPonderada([{ papel: "PRECEPTOR", notas: [1, 1] }], PESOS)).toEqual({ nota: 1, avaliacoes: 1 });
    // Média 7,6667 → 7,67.
    expect(notaEticaPonderada([{ papel: "PRECEPTOR", notas: [8, 7, 8, 8, 7, 8] }], PESOS).nota).toBe(7.67);
  });

  it("avaliação da coordenação pesa 10 vezes a de um preceptor", () => {
    // Coordenador dá média 9 e dois preceptores dão média 6: (9×10 + 6 + 6) / 12 = 8,5.
    const r = notaEticaPonderada(
      [
        { papel: "COORDINATOR", notas: [9, 9] },
        { papel: "PRECEPTOR", notas: [6, 6] },
        { papel: "PRECEPTOR", notas: [6, 6] },
      ],
      PESOS,
    );
    expect(r).toEqual({ nota: 8.5, avaliacoes: 3 });
  });

  it("usa os pesos configurados", () => {
    const r = notaEticaPonderada(
      [
        { papel: "COORDINATOR", notas: [10] },
        { papel: "PRECEPTOR", notas: [5] },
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
  it("exige nota de 1 a 10 em todas as perguntas da Avaliação", () => {
    const valores: Record<number, string> = { 1: "10", 2: "6", 3: "1" };
    expect(lerNotasAvaliacao(3, (i) => valores[i])).toEqual({ ok: [10, 6, 1] });
    expect(lerNotasAvaliacao(3, (i) => (i === 2 ? null : "4"))).toEqual({ faltando: 2 });
    expect(lerNotasAvaliacao(1, () => "11")).toEqual({ faltando: 1 });
    expect(lerNotasAvaliacao(1, () => "0")).toEqual({ faltando: 1 });
    expect(lerNotasAvaliacao(1, () => "7.5")).toEqual({ faltando: 1 });
  });

  it("comentário opcional", () => {
    expect(lerComentario("  ótimo  ")).toBe("ótimo");
    expect(lerComentario("   ")).toBeNull();
    expect(lerComentario(null)).toBeNull();
    expect(lerComentario("x".repeat(2001))).toHaveProperty("erro");
  });
});

describe("resultado do Feedback", () => {
  it("média por pergunta e geral de 0 a 10", () => {
    // Médias de 1 a 5: 4,5; 4; 3,5 (geral 4) → 8,75; 7,5; 6,25 (geral 7,5).
    const r = resultadoFeedback([{ notas: [5, 4, 3] }, { notas: [4, 4, 4] }], 3);
    expect(r).toEqual({ medias: [8.75, 7.5, 6.25], geral: 7.5, respostas: 2 });
  });

  it("N/A (nota nula) fica fora da média da pergunta; a geral é a média das perguntas com nota", () => {
    // Pergunta 1: só o 5 (10); pergunta 2: 3 e 1 → 2 (2,5); pergunta 3: ninguém deu nota.
    const r = resultadoFeedback([{ notas: [5, 3, null] }, { notas: [null, 1, null] }], 3);
    expect(r).toEqual({ medias: [10, 2.5, null], geral: 6.25, respostas: 2 });
  });

  it("todas N/A: sem nota geral", () => {
    expect(resultadoFeedback([{ notas: [null, null] }], 2)).toEqual({ medias: [null, null], geral: null, respostas: 1 });
  });

  it("sem respostas, sem médias", () => {
    expect(resultadoFeedback([], 3)).toEqual({ medias: [null, null, null], geral: null, respostas: 0 });
  });

});

describe("pendência da rodada", () => {
  const base = { tipo: "EVALUATION" as const, rotuloPeriodo: "3º Quadrimestre de 2026/2027", prazo: "2026-12-03" };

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

describe("respostas do Feedback (nota, N/A e abertas)", () => {
  const perguntas = [{ tipo: "nota" as const }, { tipo: "nota" as const }, { tipo: "aberta" as const }];
  const ler = (valores: Record<number, unknown>, aceitaNA = true) =>
    lerRespostas(perguntas, aceitaNA, (i) => valores[i]);

  it("lê notas, N/A e texto (aparado; vazio vira nulo)", () => {
    expect(ler({ 1: "4", 2: "na", 3: "  Explica bem.  " })).toEqual({
      ok: [
        { nota: 4, texto: null },
        { nota: null, texto: null },
        { nota: null, texto: "Explica bem." },
      ],
    });
    expect(ler({ 1: "1", 2: "5", 3: "   " })).toEqual({
      ok: [
        { nota: 1, texto: null },
        { nota: 5, texto: null },
        { nota: null, texto: null },
      ],
    });
  });

  it("pergunta aberta é opcional", () => {
    expect(ler({ 1: "3", 2: "3" })).toHaveProperty("ok");
  });

  it("nota faltando ou fora de 1 a 5 aponta a pergunta", () => {
    expect(ler({ 1: "3" })).toEqual({ faltando: 2 });
    expect(ler({ 1: "6", 2: "3" })).toEqual({ faltando: 1 });
  });

  it("N/A só vale onde é aceito (no Feedback)", () => {
    expect(ler({ 1: "na", 2: "3" }, false)).toEqual({ faltando: 1 });
  });

  it("texto longo demais dá erro", () => {
    expect(ler({ 1: "3", 2: "3", 3: "x".repeat(2001) })).toHaveProperty("erro");
    expect(ler({ 1: "3", 2: "3", 3: "x".repeat(2000) })).toHaveProperty("ok");
  });
});

describe("julgamento das respostas do Feedback", () => {
  it("conta aguardando, aprovadas e invalidadas (sem julgamento, como quem não avaliou, não conta)", () => {
    expect(resumoJulgamento(["PENDING", "APPROVED", "APPROVED", "INVALIDATED", null])).toEqual({
      aguardando: 1,
      aprovadas: 2,
      invalidadas: 1,
    });
    expect(resumoJulgamento([])).toEqual({ aguardando: 0, aprovadas: 0, invalidadas: 0 });
  });

  it("só finaliza com todas as respostas julgadas", () => {
    expect(motivoParaNaoFinalizarFeedback(0)).toBeNull();
    expect(motivoParaNaoFinalizarFeedback(1)).toMatch(/Falta julgar 1 resposta/);
    expect(motivoParaNaoFinalizarFeedback(3)).toMatch(/3 respostas/);
  });
});

describe("Manter a média anterior", () => {
  it("média da resposta: a mantida ou a média das perguntas (duas casas); sem notas, nenhuma", () => {
    expect(mediaDaResposta({ mantida: 8.5, notas: [] })).toBe(8.5);
    expect(mediaDaResposta({ mantida: null, notas: [8, 7, 8] })).toBe(7.67);
    expect(mediaDaResposta({ mantida: null, notas: [] })).toBeNull();
  });

  it("usa a avaliação mais recente antes da atual em que o avaliador deu nota", () => {
    const respostas = [
      { anoResidencia: 2025, numero: 3, mantida: null, notas: [6, 6] },
      { anoResidencia: 2026, numero: 1, mantida: null, notas: [9, 8] },
      // Optou por não avaliar no 2º quadrimestre: não conta.
      { anoResidencia: 2026, numero: 2, mantida: null, notas: [] },
      // Rodadas iguais ou posteriores à atual não contam.
      { anoResidencia: 2026, numero: 3, mantida: null, notas: [2, 2] },
    ];
    expect(avaliacaoAnterior(respostas, { anoResidencia: 2026, numero: 3 })).toMatchObject({ numero: 1, media: 8.5 });
    // De um ano para o outro (1º quadrimestre olha o ano anterior).
    expect(avaliacaoAnterior(respostas, { anoResidencia: 2026, numero: 1 })).toMatchObject({ anoResidencia: 2025, media: 6 });
    expect(avaliacaoAnterior(respostas, { anoResidencia: 2025, numero: 3 })).toBeNull();
  });

  it("uma média mantida também pode ser mantida de novo", () => {
    expect(avaliacaoAnterior([{ anoResidencia: 2026, numero: 2, mantida: 7.25, notas: [] }], { anoResidencia: 2026, numero: 3 })).toMatchObject({
      media: 7.25,
    });
  });
});

describe("próximo residente pendente", () => {
  const ordem = ["a", "b", "c", "d"];
  it("o primeiro pendente depois do atual", () => {
    expect(proximoPendente(ordem, new Set(["c", "d"]), "a")).toBe("c");
  });
  it("volta ao começo da lista quando não há pendente depois", () => {
    expect(proximoPendente(ordem, new Set(["a", "b"]), "c")).toBe("a");
  });
  it("ignora o próprio atual e devolve null sem pendentes", () => {
    expect(proximoPendente(ordem, new Set(["b"]), "b")).toBeNull();
    expect(proximoPendente(ordem, new Set(), "a")).toBeNull();
  });
});

describe("avaliacaoParaResidente", () => {
  const r = (notasPorPergunta: (number | null)[], comentario: string | null = null, extra: { pulou?: boolean; mantida?: boolean } = {}) => ({
    pulou: extra.pulou ?? false,
    mantida: extra.mantida ?? false,
    notasPorPergunta,
    comentario,
  });

  it("faz a média simples de cada pergunta, sem N/A", () => {
    const res = avaliacaoParaResidente(2, [r([8, null]), r([9, 7]), r([10, 6])]);
    expect(res.medias).toEqual([9, 6.5]);
    expect(res.avaliacoes).toBe(3);
  });

  it("ignora quem optou por não avaliar e a média mantida nas médias por pergunta", () => {
    const res = avaliacaoParaResidente(1, [r([6]), r([], "não vi", { pulou: true }), r([], null, { mantida: true })]);
    expect(res.medias).toEqual([6]);
    expect(res.avaliacoes).toBe(2);
    expect(res.comentarios).toEqual([]);
  });

  it("pergunta sem nenhuma nota fica sem média", () => {
    expect(avaliacaoParaResidente(1, [r([null])]).medias).toEqual([null]);
  });

  it("devolve os comentários inteiros, sem vazios e em ordem alfabética", () => {
    const res = avaliacaoParaResidente(1, [r([8], "  Pontual e cuidadoso.  "), r([9], "   "), r([7], "Atenção aos registros.")]);
    expect(res.comentarios).toEqual(["Atenção aos registros.", "Pontual e cuidadoso."]);
  });
});

describe("julgamento da Avaliação", () => {
  it("a avaliação da coordenação já entra aprovada; a do preceptor aguarda", () => {
    expect(julgamentoAoSalvarAvaliacao("COORDINATOR")).toBe("APPROVED");
    expect(julgamentoAoSalvarAvaliacao("PRECEPTOR")).toBe("PENDING");
  });

  it("notas só são publicadas sem nada aguardando julgamento", () => {
    expect(motivoParaNaoPublicarNotas(0)).toBeNull();
    expect(motivoParaNaoPublicarNotas(1)).toBe("Falta julgar 1 avaliação. Aprove ou invalide todas antes de publicar as notas.");
    expect(motivoParaNaoPublicarNotas(4)).toContain("Faltam julgar 4 avaliações");
  });

  it("Feedback julga enquanto aberto; Avaliação, enquanto não arquivada", () => {
    expect(julgamentoAberto({ tipo: "FEEDBACK", finalizada: false, arquivada: false })).toBe(true);
    expect(julgamentoAberto({ tipo: "FEEDBACK", finalizada: true, arquivada: false })).toBe(false);
    expect(julgamentoAberto({ tipo: "EVALUATION", finalizada: true, arquivada: false })).toBe(true);
    expect(julgamentoAberto({ tipo: "EVALUATION", finalizada: true, arquivada: true })).toBe(false);
  });
});
