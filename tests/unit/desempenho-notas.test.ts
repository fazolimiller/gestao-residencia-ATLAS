import { describe, expect, it } from "vitest";
import {
  anoDoResidenteEm,
  atencaoDoResidente,
  variacao,
  chaveQuadrimestre,
  lerChaveQuadrimestre,
  quadrimestresLancaveis,
  lerNotasDigitadas,
  lerRecuperacoes,
  mesmasRecuperacoes,
  SEM_RECUPERACAO,
  media,
  mesmasNotas,
  montarHistorico,
  notaTeorica,
  semNenhumaNota,
  type NotasDoQuadrimestre,
} from "@/lib/desempenho/notas";

const notas = (p: Partial<NotasDoQuadrimestre>): NotasDoQuadrimestre => ({
  provaCoordenador: null,
  provaSba: null,
  pratica: null,
  etica: null,
  ...p,
});

describe("nota Teórica", () => {
  it("é a média da Prova do Coordenador e da Prova da SBA", () => {
    expect(notaTeorica(8, 6)).toBe(7);
    expect(notaTeorica(7.25, 8.5)).toBe(7.88); // 7,875 arredonda para 7,88
  });

  it("só existe quando as duas provas foram lançadas", () => {
    expect(notaTeorica(8, null)).toBeNull();
    expect(notaTeorica(null, 8)).toBeNull();
  });
});

describe("média anual", () => {
  it("é a média dos quadrimestres lançados", () => {
    expect(media([7, 8, 9])).toEqual({ media: 8, quantidade: 3 });
    expect(media([6.5, null, 7])).toEqual({ media: 6.75, quantidade: 2 });
    expect(media([null, null, null])).toEqual({ media: null, quantidade: 0 });
  });
});

describe("ano do residente em outro ano da residência", () => {
  it("volta um ME por ano para trás", () => {
    expect(anoDoResidenteEm("R3", 2026, 2026)).toBe("R3");
    expect(anoDoResidenteEm("R3", 2026, 2025)).toBe("R2");
    expect(anoDoResidenteEm("R3", 2026, 2024)).toBe("R1");
    expect(anoDoResidenteEm("R2", 2026, 2025)).toBe("R1");
  });

  it("devolve null antes de entrar na residência ou depois de terminá-la", () => {
    expect(anoDoResidenteEm("R1", 2026, 2025)).toBeNull();
    expect(anoDoResidenteEm("R3", 2026, 2023)).toBeNull();
    expect(anoDoResidenteEm("R3", 2026, 2027)).toBeNull();
    expect(anoDoResidenteEm("R1", 2026, 2027)).toBe("R2");
  });
});

describe("notas digitadas", () => {
  it("vazio é não lançado; aceita vírgula", () => {
    expect(lerNotasDigitadas({ provaCoordenador: "8,5", provaSba: "", pratica: "7", etica: " " })).toEqual({
      ok: notas({ provaCoordenador: 8.5, pratica: 7 }),
    });
  });

  it("aponta o campo inválido", () => {
    expect(lerNotasDigitadas({ provaCoordenador: "8", provaSba: "11", pratica: "", etica: "" })).toEqual({
      erro: "provaSba",
    });
  });

  it("compara e detecta linha vazia", () => {
    expect(semNenhumaNota(notas({}))).toBe(true);
    expect(semNenhumaNota(notas({ etica: 0 }))).toBe(false);
    expect(mesmasNotas(notas({ pratica: 7 }), notas({ pratica: 7 }))).toBe(true);
    expect(mesmasNotas(notas({ pratica: 7 }), notas({ pratica: 7.5 }))).toBe(false);
  });
});

describe("montagem do Histórico em três abas", () => {
  const historico = montarHistorico([
    { anoResidente: "R1", anoResidencia: 2025, quadrimestre: 1, notas: notas({ provaCoordenador: 8, provaSba: 6, pratica: 9, etica: 10 }) },
    { anoResidente: "R1", anoResidencia: 2025, quadrimestre: 2, notas: notas({ provaCoordenador: 6, provaSba: 6, pratica: 8, etica: 9 }) },
    { anoResidente: "R1", anoResidencia: 2025, quadrimestre: 3, notas: notas({ provaCoordenador: 7, provaSba: null, pratica: 7, etica: 8 }) },
    { anoResidente: "R2", anoResidencia: 2026, quadrimestre: 1, notas: notas({ pratica: 6.5 }) },
  ]);

  it("tem sempre as três abas, na ordem", () => {
    expect(historico.map((a) => a.anoResidente)).toEqual(["R1", "R2", "R3"]);
    expect(historico[2]).toMatchObject({ anoResidencia: null });
    expect(historico[2].linhas.every((l) => l.notas === null)).toBe(true);
  });

  it("calcula a Teórica por quadrimestre e as médias anuais por dimensão", () => {
    const me1 = historico[0];
    expect(me1.anoResidencia).toBe(2025);
    expect(me1.linhas.map((l) => l.dimensoes.teorica)).toEqual([7, 6, null]);
    expect(me1.medias.teorica).toEqual({ media: 6.5, quantidade: 2 });
    expect(me1.medias.pratica).toEqual({ media: 8, quantidade: 3 });
    expect(me1.medias.etica).toEqual({ media: 9, quantidade: 3 });
  });

  it("quadrimestre sem lançamento fica vazio", () => {
    const me2 = historico[1];
    expect(me2.linhas[0].dimensoes.pratica).toBe(6.5);
    expect(me2.linhas[1].notas).toBeNull();
    expect(me2.medias.pratica).toEqual({ media: 6.5, quantidade: 1 });
  });
});

describe("recuperação", () => {
  const sem = { marcada: false, nota: "" };
  const base = notas({ provaCoordenador: 5, provaSba: 6, pratica: 8 });

  it("lê as marcadas (com nota ou pendentes) e descarta a nota da desmarcada", () => {
    expect(
      lerRecuperacoes({ teorica: { marcada: true, nota: "8,5" }, pratica: { marcada: true, nota: " " }, etica: { marcada: false, nota: "9" } }, base),
    ).toEqual({ ok: { teorica: { nota: 8.5 }, pratica: { nota: null }, etica: null } });
  });

  it("exige nota inicial (na Teórica, as duas provas) e nota válida", () => {
    expect(lerRecuperacoes({ teorica: sem, pratica: sem, etica: { marcada: true, nota: "8" } }, base)).toHaveProperty("erro");
    expect(
      lerRecuperacoes({ teorica: { marcada: true, nota: "8" }, pratica: sem, etica: sem }, notas({ provaCoordenador: 5 })),
    ).toHaveProperty("erro");
    expect(lerRecuperacoes({ teorica: { marcada: true, nota: "11" }, pratica: sem, etica: sem }, base)).toHaveProperty("erro");
  });

  it("compara: marcar sem nota já é mudança", () => {
    expect(mesmasRecuperacoes(SEM_RECUPERACAO, { ...SEM_RECUPERACAO })).toBe(true);
    expect(mesmasRecuperacoes(SEM_RECUPERACAO, { ...SEM_RECUPERACAO, etica: { nota: null } })).toBe(false);
    expect(mesmasRecuperacoes({ ...SEM_RECUPERACAO, etica: { nota: 7 } }, { ...SEM_RECUPERACAO, etica: { nota: 8 } })).toBe(false);
  });

  it("a nota da recuperação substitui a inicial (mesmo menor) na média e na atenção; pendente, vale a inicial", () => {
    const montar = (recuperacoes: Parameters<typeof mesmasRecuperacoes>[0]) =>
      montarHistorico([
        { anoResidente: "R1", anoResidencia: 2026, quadrimestre: 1, notas: notas({ provaCoordenador: 5, provaSba: 6, pratica: 8, etica: 9 }), recuperacoes },
      ])[0];
    const feita = montar({ teorica: { nota: 8 }, pratica: { nota: 7 }, etica: null });
    expect(feita.linhas[0].dimensoes).toEqual({ teorica: 8, pratica: 7, etica: 9 });
    expect(feita.linhas[0].iniciais).toEqual({ teorica: 5.5, pratica: 8, etica: 9 });
    expect(feita.medias.teorica.media).toBe(8);
    expect(atencaoDoResidente(feita, 1, 7)).toBe("EM_DIA");
    const pendente = montar({ ...SEM_RECUPERACAO, teorica: { nota: null } });
    expect(pendente.linhas[0].dimensoes.teorica).toBe(5.5);
    expect(atencaoDoResidente(pendente, 1, 7)).toBe("ABAIXO_DO_MINIMO");
  });
});

describe("quadrimestres em que se lançam notas", () => {
  it("do atual para trás, até dois anos antes, sem os futuros", () => {
    const lista = quadrimestresLancaveis("2026-11-26", 2).map((q) => chaveQuadrimestre(q.anoResidencia, q.numero));
    expect(lista).toEqual(["2026-3", "2026-2", "2026-1", "2025-3", "2025-2", "2025-1", "2024-3", "2024-2", "2024-1"]);
  });

  it("no começo do ano da residência só o 1º quadrimestre do ano atual entra", () => {
    expect(quadrimestresLancaveis("2027-03-01", 0)).toEqual([{ anoResidencia: 2027, numero: 1 }]);
  });

  it("lê a chave do quadrimestre da URL", () => {
    expect(lerChaveQuadrimestre("2026-3")).toEqual({ anoResidencia: 2026, numero: 3 });
    expect(lerChaveQuadrimestre("2026-4")).toBeNull();
    expect(lerChaveQuadrimestre("abc")).toBeNull();
  });
});

describe("visão da turma: atenção e variação", () => {
  const n = (c: number | null, s: number | null, p: number | null, e: number | null) => ({ provaCoordenador: c, provaSba: s, pratica: p, etica: e });
  const aba = (q: ReturnType<typeof n>[]) =>
    montarHistorico(q.map((notas, i) => ({ anoResidente: "R2" as const, anoResidencia: 2026, quadrimestre: (i + 1) as 1 | 2 | 3, notas })))[1];

  it("abaixo do mínimo, nota faltando ou em dia", () => {
    expect(atencaoDoResidente(aba([n(6, 7, 8, 8)]), 2, 7)).toBe("ABAIXO_DO_MINIMO"); // Teórica 6,50
    expect(atencaoDoResidente(aba([n(8, 8, 8, null)]), 2, 7)).toBe("NOTA_FALTANDO"); // 1º terminou sem Ético
    expect(atencaoDoResidente(aba([n(8, 8, 8, null)]), 1, 7)).toBe("EM_DIA"); // 1º ainda em andamento
    expect(atencaoDoResidente(aba([n(8, 8, 8, 8), n(9, 9, 9, 9)]), 3, 7)).toBe("EM_DIA");
  });

  it("variação entre os dois últimos quadrimestres com nota", () => {
    const a = aba([n(8, 8.5, 8.25, 8.25), n(8.75, 9, 9, null)]);
    expect(variacao(a, "teorica")).toEqual({ valor: 0.63, desde: 1 }); // 8,25 -> 8,88
    expect(variacao(a, "pratica")).toEqual({ valor: 0.75, desde: 1 });
    expect(variacao(a, "etica")).toBeNull();
  });
});
