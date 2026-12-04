import { describe, expect, it } from "vitest";
import {
  ETAPAS,
  faseDoProjeto,
  ordenarAtivosPrimeiro,
  situacaoDoResidente,
  prazoRelativo,
  aplicarMudancaDeEtapa,
  etapaAtrasada,
  etapaAtual,
  etapasIniciais,
  nomeDePastaValido,
  pendenciasDoUsuario,
  podeApagarDocumento,
  podeConduzirEtapas,
  podeEditarDocumento,
  podeEditarProjeto,
  podeGerenciarEquipe,
  podeEnviarDocumento,
  prazosProximosDoResidente,
  projetoAtrasado,
  resolverEquipe,
  type PassoDaLinha,
  type PessoaDaEquipe,
} from "@/lib/cientifico/regras";

const dia = (iso: string) => new Date(`${iso}T00:00:00Z`);

function passos(): PassoDaLinha[] {
  return etapasIniciais().map((e) => ({ ...e, plannedDate: null, doneDate: null }));
}

describe("etapas", () => {
  it("projeto novo: 11 etapas, a primeira em andamento", () => {
    const p = passos();
    expect(p).toHaveLength(11);
    expect(p[0].state).toBe("IN_PROGRESS");
    expect(p.slice(1).every((x) => x.state === "PENDING")).toBe(true);
    expect(etapaAtual(p)).toBe("PLANNING");
  });

  it("concluir a etapa atual grava a data e passa a próxima para em andamento", () => {
    const r = aplicarMudancaDeEtapa(passos(), "PLANNING", "DONE", dia("2026-05-01"));
    expect(r[0]).toMatchObject({ state: "DONE", doneDate: dia("2026-05-01") });
    expect(r[1].state).toBe("IN_PROGRESS");
    expect(etapaAtual(r)).toBe("PROJECT_DRAFTING");
  });

  it("'não se aplica' pula a etapa sem data de conclusão e segue para a próxima", () => {
    let r = aplicarMudancaDeEtapa(passos(), "PLANNING", "DONE", dia("2026-05-01"));
    r = aplicarMudancaDeEtapa(r, "PROJECT_DRAFTING", "SKIPPED", dia("2026-05-02"));
    expect(r[1]).toMatchObject({ state: "SKIPPED", doneDate: null });
    expect(etapaAtual(r)).toBe("CEP_SUBMISSION");
  });

  it("marcar outra etapa como em andamento rebaixa a anterior para pendente", () => {
    const r = aplicarMudancaDeEtapa(passos(), "DATA_COLLECTION", "IN_PROGRESS", dia("2026-05-01"));
    expect(r.filter((p) => p.state === "IN_PROGRESS")).toHaveLength(1);
    expect(etapaAtual(r)).toBe("DATA_COLLECTION");
    expect(r[0].state).toBe("PENDING");
  });

  it("reabrir uma etapa concluída limpa a data de conclusão", () => {
    let r = aplicarMudancaDeEtapa(passos(), "PLANNING", "DONE", dia("2026-05-01"));
    r = aplicarMudancaDeEtapa(r, "PLANNING", "PENDING", dia("2026-05-03"));
    expect(r[0]).toMatchObject({ state: "PENDING", doneDate: null });
    // A tela reabre uma etapa como "em andamento": a que estava em andamento volta a pendente.
    r = aplicarMudancaDeEtapa(r, "PLANNING", "IN_PROGRESS", dia("2026-05-03"));
    expect(r[0]).toMatchObject({ state: "IN_PROGRESS", doneDate: null });
    expect(r[1].state).toBe("PENDING");
  });

  it("com todas as etapas resolvidas, a etapa atual é Encerrado", () => {
    let r = passos();
    for (const e of ETAPAS) r = aplicarMudancaDeEtapa(r, e, "DONE", dia("2026-06-01"));
    expect(etapaAtual(r)).toBe("CLOSED");
    expect(r.every((p) => p.state === "DONE")).toBe(true);
  });
});

describe("atrasos", () => {
  const hoje = dia("2026-11-25");

  it("etapa atrasada: data prevista vencida e não concluída", () => {
    expect(etapaAtrasada({ state: "IN_PROGRESS", plannedDate: dia("2026-11-24") }, hoje)).toBe(true);
    expect(etapaAtrasada({ state: "PENDING", plannedDate: dia("2026-11-25") }, hoje)).toBe(false);
    expect(etapaAtrasada({ state: "DONE", plannedDate: dia("2026-01-01") }, hoje)).toBe(false);
    expect(etapaAtrasada({ state: "SKIPPED", plannedDate: dia("2026-01-01") }, hoje)).toBe(false);
    expect(etapaAtrasada({ state: "PENDING", plannedDate: null }, hoje)).toBe(false);
  });

  it("projeto atrasado: ativo, prazo vencido e etapas em aberto", () => {
    const abertas = [{ state: "PENDING" as const, doneDate: null }];
    expect(projetoAtrasado({ situation: "ACTIVE", dueDate: dia("2026-11-01") }, abertas, hoje)).toBe(true);
    expect(projetoAtrasado({ situation: "SUSPENDED", dueDate: dia("2026-11-01") }, abertas, hoje)).toBe(false);
    expect(projetoAtrasado({ situation: "ACTIVE", dueDate: dia("2026-12-01") }, abertas, hoje)).toBe(false);
    expect(
      projetoAtrasado({ situation: "ACTIVE", dueDate: dia("2026-11-01") }, [{ state: "DONE", doneDate: dia("2026-10-01") }], hoje),
    ).toBe(false);
  });

  it("o aviso do prazo do trabalho some quando uma etapa é concluída depois do vencimento", () => {
    const prazo = { situation: "ACTIVE" as const, dueDate: dia("2026-11-05") };
    const antes = { state: "DONE" as const, doneDate: dia("2026-10-20") };
    const emAberto = { state: "IN_PROGRESS" as const, doneDate: null };
    // Concluída antes do vencimento: o aviso continua.
    expect(projetoAtrasado(prazo, [antes, emAberto], hoje)).toBe(true);
    // Concluída depois do vencimento: o aviso some.
    expect(projetoAtrasado(prazo, [antes, { state: "DONE", doneDate: dia("2026-11-20") }, emAberto], hoje)).toBe(false);
    // Concluída no próprio dia do prazo ainda não conta (o prazo não tinha vencido).
    expect(projetoAtrasado(prazo, [{ state: "DONE", doneDate: dia("2026-11-05") }, emAberto], hoje)).toBe(true);
    // Prazo alterado para uma nova data que também venceu, sem etapa concluída depois dela: volta.
    const novoPrazo = { situation: "ACTIVE" as const, dueDate: dia("2026-11-22") };
    expect(projetoAtrasado(novoPrazo, [{ state: "DONE", doneDate: dia("2026-11-20") }, emAberto], hoje)).toBe(true);
  });

  const projeto = {
    id: "p1",
    title: "Trabalho de teste",
    situation: "ACTIVE" as const,
    dueDate: dia("2026-11-01"),
    members: [
      { userId: "res", role: "LEAD" as const },
      { userId: "ori", role: "ADVISOR" as const },
      { userId: "col", role: "COLLABORATOR" as const },
    ],
    steps: [
      { stage: "PLANNING" as const, state: "DONE" as const, plannedDate: dia("2026-03-01"), doneDate: dia("2026-03-01") as Date | null },
      { stage: "WRITING" as const, state: "IN_PROGRESS" as const, plannedDate: dia("2026-10-15"), doneDate: null as Date | null },
    ],
  };

  const residente = (id: string) => ({ id, perfil: "RESIDENT" as const });

  it("avisa todos os participantes e a coordenação; quem não participa não vê", () => {
    expect(pendenciasDoUsuario(residente("res"), [projeto], hoje).map((p) => p.tipo)).toEqual(["ETAPA", "PROJETO"]);
    expect(pendenciasDoUsuario({ id: "ori", perfil: "PRECEPTOR" }, [projeto], hoje)).toHaveLength(2);
    expect(pendenciasDoUsuario(residente("col"), [projeto], hoje)).toHaveLength(2);
    expect(pendenciasDoUsuario({ id: "coord", perfil: "COORDINATOR" }, [projeto], hoje)).toHaveLength(2);
    expect(pendenciasDoUsuario(residente("outro"), [projeto], hoje)).toEqual([]);
    expect(pendenciasDoUsuario({ id: "outro", perfil: "PRECEPTOR" }, [projeto], hoje)).toEqual([]);
  });

  it("a pendência some quando é resolvida", () => {
    const resolvido = {
      ...projeto,
      steps: [projeto.steps[0], { ...projeto.steps[1], state: "DONE" as const }],
      dueDate: dia("2027-01-01"),
    };
    expect(pendenciasDoUsuario(residente("res"), [resolvido], hoje)).toEqual([]);
  });

  it("projeto suspenso ou cancelado não gera pendência", () => {
    expect(pendenciasDoUsuario(residente("res"), [{ ...projeto, situation: "SUSPENDED" }], hoje)).toEqual([]);
    expect(pendenciasDoUsuario(residente("res"), [{ ...projeto, situation: "CANCELLED" }], hoje)).toEqual([]);
  });
});

describe("prazos próximos (aviso de 30 dias para residentes)", () => {
  const hoje = dia("2026-11-25");
  const projeto = {
    id: "p1",
    title: "Trabalho de teste",
    situation: "ACTIVE" as const,
    dueDate: dia("2026-12-25"), // faltam 30 dias
    members: [
      { userId: "res", role: "LEAD" as const },
      { userId: "ori", role: "ADVISOR" as const },
      { userId: "col", role: "COLLABORATOR" as const },
    ],
    steps: [
      { stage: "PLANNING" as const, state: "DONE" as const, plannedDate: dia("2026-11-30"), doneDate: dia("2026-11-20") as Date | null },
      { stage: "WRITING" as const, state: "IN_PROGRESS" as const, plannedDate: dia("2026-11-25"), doneDate: null as Date | null }, // vence hoje
      { stage: "SUBMITTED" as const, state: "PENDING" as const, plannedDate: dia("2026-12-26"), doneDate: null as Date | null }, // 31 dias: fora
      { stage: "DATA_COLLECTION" as const, state: "PENDING" as const, plannedDate: dia("2026-11-24"), doneDate: null as Date | null }, // vencida: fora
    ],
  };

  it("residente participante vê o prazo do trabalho e as etapas em aberto dentro de 30 dias", () => {
    const r = prazosProximosDoResidente({ id: "res", perfil: "RESIDENT" }, [projeto], hoje);
    expect(r.map((p) => [p.tipo, p.etapa, p.diasRestantes])).toEqual([
      ["ETAPA", "WRITING", 0],
      ["PROJETO", undefined, 30],
    ]);
    expect(prazosProximosDoResidente({ id: "col", perfil: "RESIDENT" }, [projeto], hoje)).toHaveLength(2);
  });

  it("só para residentes que participam de trabalhos ativos", () => {
    expect(prazosProximosDoResidente({ id: "ori", perfil: "PRECEPTOR" }, [projeto], hoje)).toEqual([]);
    expect(prazosProximosDoResidente({ id: "res", perfil: "COORDINATOR" }, [projeto], hoje)).toEqual([]);
    expect(prazosProximosDoResidente({ id: "outro", perfil: "RESIDENT" }, [projeto], hoje)).toEqual([]);
    expect(prazosProximosDoResidente({ id: "res", perfil: "RESIDENT" }, [{ ...projeto, situation: "SUSPENDED" }], hoje)).toEqual([]);
  });

  it("trabalho com todas as etapas resolvidas não avisa o prazo final", () => {
    const resolvido = { ...projeto, steps: projeto.steps.map((s) => ({ ...s, state: "DONE" as const })) };
    expect(prazosProximosDoResidente({ id: "res", perfil: "RESIDENT" }, [resolvido], hoje)).toEqual([]);
  });
});

describe("equipe do projeto", () => {
  const pessoas = new Map<string, PessoaDaEquipe>([
    ["r1", { id: "r1", perfil: "RESIDENT" }],
    ["r2", { id: "r2", perfil: "RESIDENT" }],
    ["p1", { id: "p1", perfil: "PRECEPTOR" }],
    ["c1", { id: "c1", perfil: "COORDINATOR" }],
  ]);

  it("residente que cria é o autor e responsável, sem orientador e sem colaboradores", () => {
    const r = resolverEquipe({ criador: pessoas.get("r1")!, colaboradorIds: [] }, pessoas);
    expect(r).toEqual({ ok: true, equipe: { leadId: "r1", advisorId: undefined, collaboratorIds: [] } });
  });

  it("residente não escolhe responsável, orientador nem colaboradores (os campos são ignorados)", () => {
    const r = resolverEquipe(
      { criador: pessoas.get("r1")!, responsavelId: "r2", orientadorId: "p1", colaboradorIds: ["r2"] },
      pessoas,
    );
    expect(r).toEqual({ ok: true, equipe: { leadId: "r1", advisorId: undefined, collaboratorIds: [] } });
  });

  it("preceptor que cria é o orientador e escolhe o residente responsável, sem colaboradores", () => {
    const r = resolverEquipe({ criador: pessoas.get("p1")!, responsavelId: "r2", colaboradorIds: ["r1"] }, pessoas);
    expect(r).toEqual({ ok: true, equipe: { leadId: "r2", advisorId: "p1", collaboratorIds: [] } });
    expect(resolverEquipe({ criador: pessoas.get("p1")!, colaboradorIds: [] }, pessoas)).toEqual({
      ok: false,
      erro: "Escolha o residente responsável.",
    });
  });

  it("coordenador escolhe o responsável e os colaboradores e, por padrão, orienta", () => {
    const r = resolverEquipe({ criador: pessoas.get("c1")!, responsavelId: "r1", colaboradorIds: ["r2"] }, pessoas);
    expect(r).toEqual({ ok: true, equipe: { leadId: "r1", advisorId: "c1", collaboratorIds: ["r2"] } });
    const outro = resolverEquipe({ criador: pessoas.get("c1")!, responsavelId: "r1", orientadorId: "p1", colaboradorIds: [] }, pessoas);
    expect(outro.ok && outro.equipe.advisorId).toBe("p1");
  });

  it("o responsável precisa ser residente e o orientador não pode ser residente", () => {
    expect(resolverEquipe({ criador: pessoas.get("p1")!, responsavelId: "c1", colaboradorIds: [] }, pessoas).ok).toBe(false);
    expect(resolverEquipe({ criador: pessoas.get("c1")!, responsavelId: "r1", orientadorId: "r2", colaboradorIds: [] }, pessoas).ok).toBe(false);
    expect(resolverEquipe({ criador: pessoas.get("c1")!, responsavelId: "r1", orientadorId: "inexistente", colaboradorIds: [] }, pessoas).ok).toBe(false);
  });

  it("colaboradores repetidos, o responsável e o orientador não entram duas vezes", () => {
    const r = resolverEquipe(
      { criador: pessoas.get("c1")!, responsavelId: "r1", orientadorId: "p1", colaboradorIds: ["r2", "r2", "r1", "p1"] },
      pessoas,
    );
    expect(r.ok && r.equipe.collaboratorIds).toEqual(["r2"]);
  });

  it("colaborador desconhecido: erro", () => {
    const r = resolverEquipe({ criador: pessoas.get("c1")!, responsavelId: "r1", colaboradorIds: ["x"] }, pessoas);
    expect(r.ok).toBe(false);
  });

  it("etapas e prazos: só a coordenação e o orientador conduzem", () => {
    expect(podeConduzirEtapas("COORDINATOR", null)).toBe(true);
    expect(podeConduzirEtapas("PRECEPTOR", "ADVISOR")).toBe(true);
    expect(podeConduzirEtapas("COORDINATOR", "ADVISOR")).toBe(true);
    expect(podeConduzirEtapas("RESIDENT", "LEAD")).toBe(false);
    expect(podeConduzirEtapas("RESIDENT", "COLLABORATOR")).toBe(false);
    expect(podeConduzirEtapas("PRECEPTOR", "COLLABORATOR")).toBe(false);
    expect(podeConduzirEtapas("PRECEPTOR", null)).toBe(false);
  });

  it("só a coordenação gerencia a equipe depois de criado o trabalho", () => {
    expect(podeGerenciarEquipe("COORDINATOR")).toBe(true);
    expect(podeGerenciarEquipe("PRECEPTOR")).toBe(false);
    expect(podeGerenciarEquipe("RESIDENT")).toBe(false);
  });
});

describe("permissões por contexto", () => {
  it("edita o projeto: qualquer participante e a coordenação; residente de fora não", () => {
    expect(podeEditarProjeto("RESIDENT", "COLLABORATOR")).toBe(true);
    expect(podeEditarProjeto("PRECEPTOR", "ADVISOR")).toBe(true);
    expect(podeEditarProjeto("COORDINATOR", null)).toBe(true);
    expect(podeEditarProjeto("RESIDENT", null)).toBe(false);
    expect(podeEditarProjeto("PRECEPTOR", null)).toBe(false);
  });

  const biblioteca = { area: "LIBRARY" as const };
  const projeto = { area: "PROJECT" as const };

  it("Biblioteca: preceptor e coordenação enviam; residente não", () => {
    expect(podeEnviarDocumento({ perfil: "PRECEPTOR", contexto: biblioteca, papelNoProjeto: null })).toBe(true);
    expect(podeEnviarDocumento({ perfil: "COORDINATOR", contexto: biblioteca, papelNoProjeto: null })).toBe(true);
    expect(podeEnviarDocumento({ perfil: "RESIDENT", contexto: biblioteca, papelNoProjeto: null })).toBe(false);
  });

  it("Biblioteca: só a coordenação edita; o preceptor só apaga o que enviou", () => {
    expect(podeEditarDocumento({ perfil: "PRECEPTOR", contexto: biblioteca, papelNoProjeto: null })).toBe(false);
    expect(podeEditarDocumento({ perfil: "COORDINATOR", contexto: biblioteca, papelNoProjeto: null })).toBe(true);
    const base = { contexto: biblioteca, papelNoProjeto: null, donoId: "p1" };
    expect(podeApagarDocumento({ ...base, perfil: "PRECEPTOR", usuarioId: "p1" })).toBe(true);
    expect(podeApagarDocumento({ ...base, perfil: "PRECEPTOR", usuarioId: "p2" })).toBe(false);
    expect(podeApagarDocumento({ ...base, perfil: "COORDINATOR", usuarioId: "c1" })).toBe(true);
    expect(podeApagarDocumento({ ...base, perfil: "RESIDENT", usuarioId: "p1" })).toBe(false);
  });

  it("projeto: participantes e coordenação enviam, editam e apagam; quem não participa não", () => {
    for (const papel of ["LEAD", "ADVISOR", "COLLABORATOR"] as const) {
      expect(podeEnviarDocumento({ perfil: "RESIDENT", contexto: projeto, papelNoProjeto: papel })).toBe(true);
      expect(podeEditarDocumento({ perfil: "RESIDENT", contexto: projeto, papelNoProjeto: papel })).toBe(true);
      expect(
        podeApagarDocumento({ perfil: "RESIDENT", usuarioId: "u", donoId: "outro", contexto: projeto, papelNoProjeto: papel }),
      ).toBe(true);
    }
    expect(podeEnviarDocumento({ perfil: "RESIDENT", contexto: projeto, papelNoProjeto: null })).toBe(false);
    expect(podeEnviarDocumento({ perfil: "PRECEPTOR", contexto: projeto, papelNoProjeto: null })).toBe(false);
    expect(podeEditarDocumento({ perfil: "RESIDENT", contexto: projeto, papelNoProjeto: null })).toBe(false);
    expect(
      podeApagarDocumento({ perfil: "PRECEPTOR", usuarioId: "p1", donoId: "p1", contexto: projeto, papelNoProjeto: null }),
    ).toBe(false);
    expect(podeEnviarDocumento({ perfil: "COORDINATOR", contexto: projeto, papelNoProjeto: null })).toBe(true);
  });
});

describe("pastas", () => {
  it("valida o nome", () => {
    expect(nomeDePastaValido("Estatística")).toBe(true);
    expect(nomeDePastaValido("  ")).toBe(false);
    expect(nomeDePastaValido("a/b")).toBe(false);
    expect(nomeDePastaValido("x".repeat(81))).toBe(false);
  });
});

describe("fase do trabalho e prazo em linguagem simples", () => {
  const dia = (iso: string) => new Date(`${iso}T00:00:00Z`);
  it("agrupa as 11 etapas em quatro fases", () => {
    expect(faseDoProjeto("PLANNING", "ACTIVE")).toBe("PROJETO");
    expect(faseDoProjeto("AWAITING_APPROVAL", "ACTIVE")).toBe("PROJETO");
    expect(faseDoProjeto("DATA_COLLECTION", "ACTIVE")).toBe("EXECUCAO");
    expect(faseDoProjeto("WRITING", "ACTIVE")).toBe("EXECUCAO");
    expect(faseDoProjeto("SUBMITTED", "ACTIVE")).toBe("PUBLICACAO");
    expect(faseDoProjeto("PUBLISHED", "ACTIVE")).toBe("PUBLICACAO");
    expect(faseDoProjeto("CLOSED", "ACTIVE")).toBe("ENCERRADO");
    expect(faseDoProjeto("WRITING", "SUSPENDED")).toBe("ENCERRADO");
  });
  it("descreve o prazo e o tom", () => {
    const hoje = dia("2026-11-27");
    expect(prazoRelativo(dia("2026-11-27"), hoje)).toEqual({ texto: "vence hoje", tom: "perto" });
    expect(prazoRelativo(dia("2026-11-28"), hoje)).toEqual({ texto: "vence em 1 dia", tom: "perto" });
    expect(prazoRelativo(dia("2026-12-09"), hoje)).toEqual({ texto: "vence em 12 dias", tom: "perto" });
    expect(prazoRelativo(dia("2026-11-24"), hoje)).toEqual({ texto: "venceu há 3 dias", tom: "vencido" });
    expect(prazoRelativo(dia("2027-03-25"), hoje)).toEqual({ texto: "em 4 meses", tom: "normal" });
    expect(prazoRelativo(dia("2028-11-27"), hoje).texto).toBe("em 2 anos");
  });
});

describe("situação do residente no relatório", () => {
  const t = (encerrado: boolean, atrasado: boolean, dias: number | null) => ({ encerrado, atrasado, diasAteProximaData: dias });
  it("sem trabalho, concluído, atrasado, prazo perto e em dia", () => {
    expect(situacaoDoResidente([])).toBe("SEM_TRABALHO");
    expect(situacaoDoResidente([t(true, false, null)])).toBe("CONCLUIDO");
    expect(situacaoDoResidente([t(false, false, 90), t(false, true, null)])).toBe("ATRASADO");
    expect(situacaoDoResidente([t(false, false, 4), t(false, false, 200)])).toBe("PRAZO_PERTO");
    expect(situacaoDoResidente([t(false, false, 45), t(true, false, null)])).toBe("EM_DIA");
    expect(situacaoDoResidente([t(false, false, null)])).toBe("EM_DIA");
  });
});

describe("ordem da lista de Trabalhos", () => {
  it("em andamento primeiro, encerrados por último, mantendo a ordem dentro de cada grupo", () => {
    const lista = [
      { id: "concluido-recente", fase: "ENCERRADO" as const },
      { id: "execucao", fase: "EXECUCAO" as const },
      { id: "cancelado", fase: "ENCERRADO" as const },
      { id: "projeto", fase: "PROJETO" as const },
      { id: "publicacao", fase: "PUBLICACAO" as const },
    ];
    expect(ordenarAtivosPrimeiro(lista).map((t) => t.id)).toEqual([
      "execucao",
      "projeto",
      "publicacao",
      "concluido-recente",
      "cancelado",
    ]);
  });
});
