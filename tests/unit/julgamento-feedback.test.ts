import { describe, expect, it } from "vitest";
import { etapasDaAvaliacao, etapasDoFeedback, filtrarRespostas, hrefFiltro, lerFiltroJulgamento, type FiltroJulgamento } from "@/lib/desempenho/julgamento";

const r = (id: number, julgamento: "PENDING" | "APPROVED" | "INVALIDATED", alvo: string, temTexto = false, autor = "p1") => ({
  id,
  julgamento,
  alvo,
  temTexto,
  autor,
});
const lista = [r(1, "APPROVED", "a", true), r(2, "PENDING", "b"), r(3, "INVALIDATED", "a"), r(4, "PENDING", "a", true, "p2")];
const f = (mudar: Partial<FiltroJulgamento>): FiltroJulgamento => ({ situacao: "ALL", alvo: "", autor: "", texto: "", ...mudar });

describe("filtros do julgamento do Feedback", () => {
  it("abre em Aguardando enquanto houver o que julgar; depois, em Todas", () => {
    expect(lerFiltroJulgamento({}, 2, []).situacao).toBe("PENDING");
    expect(lerFiltroJulgamento({}, 0, []).situacao).toBe("ALL");
    expect(lerFiltroJulgamento({ situacao: "APPROVED" }, 2, []).situacao).toBe("APPROVED");
    expect(lerFiltroJulgamento({ situacao: "qualquer" }, 0, []).situacao).toBe("ALL");
  });

  it("só aceita pessoa e autor válidos e lê o filtro de texto", () => {
    expect(lerFiltroJulgamento({ alvo: "a", texto: "1" }, 0, ["a"])).toEqual(f({ alvo: "a", texto: "com" }));
    expect(lerFiltroJulgamento({ texto: "0" }, 0, []).texto).toBe("sem");
    expect(lerFiltroJulgamento({ texto: "x" }, 0, []).texto).toBe("");
    expect(lerFiltroJulgamento({ alvo: "x" }, 0, ["a"]).alvo).toBe("");
  });

  it("autor só vale quando há autores válidos (o Feedback é anônimo e não passa nenhum)", () => {
    expect(lerFiltroJulgamento({ autor: "p1" }, 0, []).autor).toBe("");
    expect(lerFiltroJulgamento({ autor: "p1" }, 0, [], ["p1"]).autor).toBe("p1");
  });

  it("filtra por situação, pessoa, autor e texto", () => {
    expect(filtrarRespostas(lista, f({ situacao: "PENDING" })).map((x) => x.id)).toEqual([2, 4]);
    expect(filtrarRespostas(lista, f({ alvo: "a" })).map((x) => x.id)).toEqual([4, 1, 3]);
    expect(filtrarRespostas(lista, f({ texto: "com" })).map((x) => x.id)).toEqual([4, 1]);
    expect(filtrarRespostas(lista, f({ texto: "sem" })).map((x) => x.id)).toEqual([2, 3]);
    expect(filtrarRespostas(lista, f({ autor: "p2" })).map((x) => x.id)).toEqual([4]);
  });

  it("em Todas, as que aguardam vêm primeiro, sem mudar a ordem entre as demais", () => {
    expect(filtrarRespostas(lista, f({})).map((x) => x.id)).toEqual([2, 4, 1, 3]);
  });

  it("endereço com os filtros", () => {
    expect(hrefFiltro("/x", f({ situacao: "PENDING" }))).toBe("/x?situacao=PENDING");
    expect(hrefFiltro("/x", f({ alvo: "a", texto: "com" }))).toBe("/x?situacao=ALL&alvo=a&texto=1");
    expect(hrefFiltro("/x", f({ autor: "p1", texto: "sem" }))).toBe("/x?situacao=ALL&autor=p1&texto=0");
  });
});

describe("etapas do Feedback", () => {
  const base = { feitas: 5, esperadas: 10, recebidas: 4, aguardando: 2, finalizada: false, prazoVencido: false };
  const estados = (e: ReturnType<typeof etapasDoFeedback>) => e.map((x) => x.estado);

  it("respondendo e julgando ao mesmo tempo", () => {
    const e = etapasDoFeedback(base);
    expect(estados(e)).toEqual(["atual", "atual", "futura", "futura"]);
    expect(e[0].detalhe).toBe("5 de 10");
    expect(e[1].detalhe).toBe("2 aguardando");
  });

  it("tudo julgado: pronto para finalizar", () => {
    const e = etapasDoFeedback({ ...base, feitas: 10, aguardando: 0 });
    expect(estados(e)).toEqual(["feita", "feita", "atual", "futura"]);
    expect(e[2].detalhe).toBe("pronto para finalizar");
  });

  it("sem respostas ainda", () => {
    const e = etapasDoFeedback({ ...base, feitas: 0, recebidas: 0, aguardando: 0, prazoVencido: true });
    expect(estados(e)).toEqual(["atual", "futura", "futura", "futura"]);
    expect(e[0].detalhe).toBe("0 de 10 · prazo vencido");
  });

  it("finalizado: todas feitas", () => {
    expect(estados(etapasDoFeedback({ ...base, aguardando: 0, finalizada: true }))).toEqual(["feita", "feita", "feita", "feita"]);
  });
});

describe("etapas da Avaliação", () => {
  const base = { feitas: 5, esperadas: 10, recebidas: 5, aguardando: 3, finalizada: false, publicada: false, prazoVencido: false };
  const estados = (e: ReturnType<typeof etapasDaAvaliacao>) => e.map((x) => x.estado);

  it("respondendo e julgando ao mesmo tempo", () => {
    const e = etapasDaAvaliacao(base);
    expect(estados(e)).toEqual(["atual", "atual", "futura", "futura"]);
    expect(e[3].detalhe).toBe("depois de finalizar");
  });

  it("finalizada com avaliações a julgar: publicar espera o julgamento", () => {
    const e = etapasDaAvaliacao({ ...base, feitas: 10, finalizada: true });
    expect(estados(e)).toEqual(["feita", "atual", "feita", "futura"]);
    expect(e[3].detalhe).toBe("depois de julgar tudo");
  });

  it("tudo julgado: pronto para publicar", () => {
    const e = etapasDaAvaliacao({ ...base, feitas: 10, aguardando: 0, finalizada: true });
    expect(estados(e)).toEqual(["feita", "feita", "feita", "atual"]);
    expect(e[3].detalhe).toBe("pronto para publicar");
  });

  it("publicada e tudo julgado: todas feitas", () => {
    expect(estados(etapasDaAvaliacao({ ...base, aguardando: 0, finalizada: true, publicada: true }))).toEqual([
      "feita",
      "feita",
      "feita",
      "feita",
    ]);
  });
});
