import { describe, expect, it } from "vitest";
import { descreverAcao, detalharResumo, prefixosDaArea } from "@/lib/auditoria";

describe("auditoria legível", () => {
  it("traduz ações conhecidas e põe na área certa", () => {
    expect(descreverAcao("rodada.excluida")).toEqual({ rotulo: "Rodada excluída", area: "DESEMPENHO" });
    expect(descreverAcao("escala.publicada")).toEqual({ rotulo: "Escala do mês publicada", area: "ESCALAS" });
    expect(descreverAcao("usuario.senha_redefinida")).toEqual({ rotulo: "Senha redefinida", area: "CONTAS" });
    expect(descreverAcao("relatorio.cientifico.exportado").area).toBe("CIENTIFICO");
  });

  it("ação desconhecida vira texto legível em Outras", () => {
    expect(descreverAcao("algo_novo.feito")).toEqual({ rotulo: "Algo novo feito", area: "OUTRAS" });
  });

  it("prefixos de uma área", () => {
    expect(prefixosDaArea("CONTAS").sort()).toEqual(["conta_google.", "matriz.", "perfil.", "primeiro_acesso.", "residencia.", "usuario."]);
  });

  it("detalha o resumo sem identificadores longos", () => {
    expect(detalharResumo("regra_folga.editada", { ano: "R1", tipoDia: "SATURDAY", antes: 2, dias: 3 })).toBe(
      "R1 · Plantão no sábado: 2 dias → 3 dias",
    );
    expect(detalharResumo("folgas.recalculadas", { atribuicoes: 28 })).toBe("28 plantões de hoje em diante");
    expect(detalharResumo("servico.criado", { tipo: "INTERNAL", usos: ["DAILY"], cobertura: 2 })).toBe(
      "tipo: interno · usado em: escala diária · mínimo por dia: 2",
    );
    expect(detalharResumo("rodada.aberta", { ano: 2026, tipo: "EVALUATION", prazo: "2026-12-05", numero: 3 })).toBe(
      "Avaliação · 3º quadrimestre de 2026/2027 · prazo: 05/12/2026",
    );
    // Listas de identificadores viram só a quantidade; objetos não aparecem como "[object Object]".
    expect(detalharResumo("notas.lancadas", { ano: 2026, numero: 2, residentes: ["34061fd1-06e0-468f-823c-23edc89b556f"] })).toBe(
      "2º quadrimestre de 2026/2027 · residentes: 1",
    );
    expect(detalharResumo("nota_etica.publicada", { ajustes: [{ a: 1 }], residentes: 7 })).toBe("ajustes: 1 · residentes: 7");
    expect(detalharResumo("x.y", { id: "cmwy1u38abcdefghijklmnop" })).toBeNull();
    expect(detalharResumo("x.y", null)).toBeNull();
    expect(detalharResumo("x.y", { totalApagado: 2, notasEticasApagadas: 0 })).toBe("total apagado: 2 · notas Ético-profissional apagadas: 0");
  });
});

describe("faltas e atrasos na auditoria", () => {
  it("ações de faltas ficam no Desempenho, com rótulo e detalhe legíveis", () => {
    expect(descreverAcao("faltas.excluido")).toEqual({ rotulo: "Falta ou atraso excluído", area: "DESEMPENHO" });
    expect(detalharResumo("faltas.registrado", { residenteId: "459a54b1-f71c-4e76-afe1-7c61d12b6ca0", tipo: "LATENESS", data: "2026-11-26", justificada: false })).toBe(
      "tipo: atraso · data: 26/11/2026 · justificado: não",
    );
  });
});
