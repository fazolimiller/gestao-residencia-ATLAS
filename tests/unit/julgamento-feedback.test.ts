import { describe, expect, it } from "vitest";
import { etapasDoFeedback, filtrarRespostas, hrefFiltro, lerFiltroJulgamento } from "@/lib/desempenho/julgamento";

const r = (id: number, julgamento: "PENDING" | "APPROVED" | "INVALIDATED", alvo: string, temTexto = false) => ({ id, julgamento, alvo, temTexto });
const lista = [r(1, "APPROVED", "a", true), r(2, "PENDING", "b"), r(3, "INVALIDATED", "a"), r(4, "PENDING", "a", true)];

describe("filtros do julgamento do Feedback", () => {
  it("abre em Aguardando enquanto houver o que julgar; depois, em Todas", () => {
    expect(lerFiltroJulgamento({}, 2, []).situacao).toBe("PENDING");
    expect(lerFiltroJulgamento({}, 0, []).situacao).toBe("ALL");
    expect(lerFiltroJulgamento({ situacao: "APPROVED" }, 2, []).situacao).toBe("APPROVED");
    expect(lerFiltroJulgamento({ situacao: "qualquer" }, 0, []).situacao).toBe("ALL");
  });

  it("só aceita pessoa do staff da rodada e lê o Só com texto", () => {
    expect(lerFiltroJulgamento({ alvo: "a", texto: "1" }, 0, ["a"])).toEqual({ situacao: "ALL", alvo: "a", soTexto: true });
    expect(lerFiltroJulgamento({ alvo: "x" }, 0, ["a"]).alvo).toBe("");
  });

  it("filtra por situação, pessoa e texto", () => {
    expect(filtrarRespostas(lista, { situacao: "PENDING", alvo: "", soTexto: false }).map((x) => x.id)).toEqual([2, 4]);
    expect(filtrarRespostas(lista, { situacao: "ALL", alvo: "a", soTexto: false }).map((x) => x.id)).toEqual([4, 1, 3]);
    expect(filtrarRespostas(lista, { situacao: "ALL", alvo: "", soTexto: true }).map((x) => x.id)).toEqual([4, 1]);
  });

  it("em Todas, as que aguardam vêm primeiro, sem mudar a ordem entre as demais", () => {
    expect(filtrarRespostas(lista, { situacao: "ALL", alvo: "", soTexto: false }).map((x) => x.id)).toEqual([2, 4, 1, 3]);
  });

  it("endereço com os filtros", () => {
    expect(hrefFiltro("/x", { situacao: "PENDING", alvo: "", soTexto: false })).toBe("/x?situacao=PENDING");
    expect(hrefFiltro("/x", { situacao: "ALL", alvo: "a", soTexto: true })).toBe("/x?situacao=ALL&alvo=a&texto=1");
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
