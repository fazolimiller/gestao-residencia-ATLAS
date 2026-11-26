"use server";

import { revalidatePath } from "next/cache";
import { exigirPermissao } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/audit";
import { db } from "@/lib/db";
import { hojeBrasil, paraDiaCalendario } from "@/lib/datas";
import { lerChaveQuadrimestre } from "@/lib/desempenho/notas";
import {
  calcularNotasEticas,
  carregarRodada,
  participantesDaAvaliacao,
  participantesDoFeedback,
  type RodadaCompleta,
} from "@/lib/desempenho/rodadas-consultas";
import { lerComentario, lerNotasLikert } from "@/lib/desempenho/rodadas";
import { anosOferecidos, formatarNota, lerNota, rotuloAnoResidencia, rotuloQuadrimestre } from "@/lib/desempenho/regras";
import { ROTULO_TIPO, type TipoFormulario } from "@/lib/desempenho/formularios";

export type EstadoRodada = { erro?: string; ok?: string };

function revalidar() {
  revalidatePath("/desempenho", "layout");
  revalidatePath("/");
}

// ---------------------------------------------------------------------------
// Abrir e finalizar (coordenação)
// ---------------------------------------------------------------------------

/** Abre a rodada do formulário em um quadrimestre, com a versão em uso e um prazo. */
export async function abrirRodada(tipo: TipoFormulario, _: EstadoRodada, dados: FormData): Promise<EstadoRodada> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  if (tipo !== "EVALUATION" && tipo !== "FEEDBACK") return { erro: "Formulário inválido." };
  const hoje = hojeBrasil();

  const chave = lerChaveQuadrimestre(String(dados.get("quadrimestre") ?? ""));
  // Como na tela de Quadrimestres: do ano da residência atual aos cinco seguintes.
  const permitido = chave && anosOferecidos(hoje).includes(chave.anoResidencia);
  if (!chave || !permitido) return { erro: "Escolha um quadrimestre do ano atual ou dos próximos anos." };

  const prazoTexto = String(dados.get("prazo") ?? "");
  const prazo = paraDiaCalendario(prazoTexto);
  if (!prazo) return { erro: "Informe o prazo para responder." };
  if (prazoTexto < hoje) return { erro: "O prazo não pode ser anterior a hoje." };

  const versao = await db.formVersion.findFirst({
    where: { kind: tipo, publishedAt: { not: null } },
    orderBy: { version: "desc" },
    select: { id: true, version: true },
  });
  if (!versao) return { erro: `Publique uma versão do formulário de ${ROTULO_TIPO[tipo]} antes de abrir.` };

  const rotulo = `${rotuloQuadrimestre(chave.numero)} de ${rotuloAnoResidencia(chave.anoResidencia)}`;
  const criada = await db.$transaction(async (tx) => {
    const termo = await tx.academicTerm.upsert({
      where: { academicYear_number: { academicYear: chave.anoResidencia, number: chave.numero } },
      create: { academicYear: chave.anoResidencia, number: chave.numero, createdById: ator.id },
      update: {},
      select: { id: true },
    });
    const existente = await tx.formRound.findUnique({
      where: { termId_kind: { termId: termo.id, kind: tipo } },
      select: { id: true },
    });
    if (existente) return null;
    return tx.formRound.create({
      data: { termId: termo.id, kind: tipo, versionId: versao.id, deadline: prazo, openedById: ator.id },
      select: { id: true },
    });
  });
  if (!criada) return { erro: `A ${ROTULO_TIPO[tipo]} do ${rotulo} já foi aberta.` };

  await registrarAuditoria({
    atorId: ator.id,
    acao: "rodada.aberta",
    entidade: "form_round",
    entidadeId: criada.id,
    resumo: { tipo, ano: chave.anoResidencia, numero: chave.numero, versao: versao.version, prazo: prazoTexto },
  });
  revalidar();
  return { ok: `${ROTULO_TIPO[tipo]} do ${rotulo} aberta (formulário versão ${versao.version}).` };
}

/** A coordenação finaliza a rodada antes de todos responderem. */
export async function finalizarRodada(id: string): Promise<EstadoRodada> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  const r = await db.formRound.updateMany({
    where: { id, status: "OPEN" },
    data: { status: "FINALIZED", finalizedAt: new Date(), finalizedById: ator.id },
  });
  if (r.count === 0) return { erro: "Esta rodada já está finalizada." };
  await registrarAuditoria({ atorId: ator.id, acao: "rodada.finalizada", entidade: "form_round", entidadeId: id });
  revalidar();
  return { ok: "Rodada finalizada." };
}

// ---------------------------------------------------------------------------
// Avaliação: preceptores e coordenação avaliam os residentes
// ---------------------------------------------------------------------------

async function rodadaDeAvaliacaoAberta(
  roundId: string,
  residenteId: string,
): Promise<{ rodada: RodadaCompleta } | { erro: string }> {
  const hoje = hojeBrasil();
  const rodada = await carregarRodada(roundId, hoje);
  if (!rodada || rodada.tipo !== "EVALUATION") return { erro: "Avaliação não encontrada." };
  if (rodada.finalizada) return { erro: "Esta avaliação já foi finalizada e não aceita mais respostas." };
  const { residentes } = await participantesDaAvaliacao(rodada, hoje);
  if (!residentes.some((r) => r.id === residenteId)) return { erro: "Residente não faz parte desta avaliação." };
  return { rodada };
}

/** Se todos responderam sobre todos, a rodada termina sozinha. */
async function finalizarSeCompleta(rodada: RodadaCompleta) {
  const hoje = hojeBrasil();
  const { progresso } =
    rodada.tipo === "EVALUATION"
      ? await participantesDaAvaliacao(rodada, hoje)
      : await participantesDoFeedback(rodada, hoje);
  if (!progresso.completa) return false;
  await db.formRound.updateMany({
    where: { id: rodada.id, status: "OPEN" },
    data: { status: "FINALIZED", finalizedAt: new Date() },
  });
  return true;
}

export async function salvarAvaliacao(
  roundId: string,
  residenteId: string,
  _: EstadoRodada,
  dados: FormData,
): Promise<EstadoRodada> {
  const avaliador = await exigirPermissao("desempenho.avaliar");
  if (avaliador.id === residenteId) return { erro: "Ninguém avalia a si mesmo." };
  const r = await rodadaDeAvaliacaoAberta(roundId, residenteId);
  if ("erro" in r) return r;
  const { rodada } = r;

  const notas = lerNotasLikert(rodada.perguntas.length, (i) => dados.get(`q-${i}`));
  if ("faltando" in notas) return { erro: `Dê uma nota de 1 a 5 na pergunta ${notas.faltando}.` };
  const comentario = rodada.conteudo.permiteComentario ? lerComentario(dados.get("q-comentario")) : null;
  if (comentario && typeof comentario === "object") return comentario;

  await db.$transaction(async (tx) => {
    const resposta = await tx.formResponse.upsert({
      where: { roundId_respondentId_targetId: { roundId, respondentId: avaliador.id, targetId: residenteId } },
      create: {
        roundId,
        respondentId: avaliador.id,
        respondentRole: avaliador.perfil,
        targetId: residenteId,
        comment: comentario,
      },
      update: { respondentRole: avaliador.perfil, skipped: false, comment: comentario },
      select: { id: true },
    });
    await tx.formAnswer.deleteMany({ where: { responseId: resposta.id } });
    await tx.formAnswer.createMany({
      data: rodada.perguntas.map((p, i) => ({ responseId: resposta.id, questionId: p.id, score: notas.ok[i] })),
    });
  });
  const terminou = await finalizarSeCompleta(rodada);
  revalidar();
  return {
    ok: terminou
      ? "Avaliação salva. Todos responderam e a rodada foi finalizada."
      : "Avaliação salva. Você pode alterá-la enquanto a rodada estiver aberta.",
  };
}

export async function naoAvaliarResidente(roundId: string, residenteId: string): Promise<EstadoRodada> {
  const avaliador = await exigirPermissao("desempenho.avaliar");
  const r = await rodadaDeAvaliacaoAberta(roundId, residenteId);
  if ("erro" in r) return r;

  await db.$transaction(async (tx) => {
    const resposta = await tx.formResponse.upsert({
      where: { roundId_respondentId_targetId: { roundId, respondentId: avaliador.id, targetId: residenteId } },
      create: { roundId, respondentId: avaliador.id, respondentRole: avaliador.perfil, targetId: residenteId, skipped: true },
      update: { skipped: true, comment: null },
      select: { id: true },
    });
    await tx.formAnswer.deleteMany({ where: { responseId: resposta.id } });
  });
  const terminou = await finalizarSeCompleta(r.rodada);
  revalidar();
  return { ok: terminou ? "Registrado. Todos responderam e a rodada foi finalizada." : "Registrado: você optou por não avaliar este residente." };
}

// ---------------------------------------------------------------------------
// Nota Ético-profissional: conferência e publicação no Histórico (coordenação)
// ---------------------------------------------------------------------------

/**
 * Publica a nota Ético-profissional de cada residente no Histórico. A coordenação pode ajustar a
 * nota calculada; todo ajuste exige justificativa e fica na auditoria.
 */
export async function publicarNotasEticas(roundId: string, _: EstadoRodada, dados: FormData): Promise<EstadoRodada> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  const rodada = await carregarRodada(roundId, hojeBrasil());
  if (!rodada || rodada.tipo !== "EVALUATION") return { erro: "Avaliação não encontrada." };
  if (!rodada.finalizada) return { erro: "Finalize a avaliação antes de publicar as notas." };

  const calculadas = await calcularNotasEticas(rodada, hojeBrasil());
  const gravar: { residenteId: string; anoResidente: "ME1" | "ME2" | "ME3"; nota: number }[] = [];
  const ajustes: { residente: string; calculada: number | null; final: number; justificativa: string }[] = [];

  for (const c of calculadas) {
    const texto = String(dados.get(`nota:${c.residente.id}`) ?? "").trim();
    if (texto === "") {
      if (c.nota !== null) gravar.push({ residenteId: c.residente.id, anoResidente: c.residente.anoResidente, nota: c.nota });
      continue;
    }
    const nota = lerNota(texto);
    if (nota === null) return { erro: `${c.residente.nome}: informe uma nota de 0 a 10, com até duas casas decimais.` };
    if (c.nota === null || Math.round(nota * 100) !== Math.round(c.nota * 100)) {
      const justificativa = String(dados.get(`justificativa:${c.residente.id}`) ?? "").trim();
      if (justificativa.length < 5) {
        return {
          erro: `${c.residente.nome}: a nota ${formatarNota(nota)} difere da calculada; escreva a justificativa do ajuste.`,
        };
      }
      ajustes.push({ residente: c.residente.id, calculada: c.nota, final: nota, justificativa: justificativa.slice(0, 500) });
    }
    gravar.push({ residenteId: c.residente.id, anoResidente: c.residente.anoResidente, nota });
  }
  if (gravar.length === 0) return { erro: "Não há notas para publicar: nenhum residente foi avaliado." };

  await db.$transaction(async (tx) => {
    const termo = await tx.academicTerm.findUniqueOrThrow({
      where: { academicYear_number: { academicYear: rodada.anoResidencia, number: rodada.numero } },
      select: { id: true },
    });
    for (const g of gravar) {
      await tx.termGrade.upsert({
        where: { termId_residentId: { termId: termo.id, residentId: g.residenteId } },
        create: { termId: termo.id, residentId: g.residenteId, residentYear: g.anoResidente, ethical: g.nota, updatedById: ator.id },
        update: { ethical: g.nota, updatedById: ator.id },
      });
    }
    await tx.formRound.update({ where: { id: roundId }, data: { gradesPublishedAt: new Date() } });
  });

  await registrarAuditoria({
    atorId: ator.id,
    acao: "nota_etica.publicada",
    entidade: "form_round",
    entidadeId: roundId,
    resumo: { residentes: gravar.length, ajustes },
  });
  revalidar();
  return {
    ok: `Notas Ético-profissional de ${gravar.length} residente(s) publicadas no Histórico${
      ajustes.length ? `, com ${ajustes.length} ajuste(s) registrado(s) na auditoria` : ""
    }.`,
  };
}

// ---------------------------------------------------------------------------
// Feedback: residentes avaliam o staff (anônimo na tela)
// ---------------------------------------------------------------------------

async function rodadaDeFeedbackAberta(
  roundId: string,
  residenteId: string,
  alvoId: string,
): Promise<{ rodada: RodadaCompleta } | { erro: string }> {
  const hoje = hojeBrasil();
  const rodada = await carregarRodada(roundId, hoje);
  if (!rodada || rodada.tipo !== "FEEDBACK") return { erro: "Feedback não encontrado." };
  if (rodada.finalizada) return { erro: "Este feedback já foi finalizado e não aceita mais respostas." };
  const { residentes, staff } = await participantesDoFeedback(rodada, hoje);
  if (!residentes.some((r) => r.id === residenteId)) return { erro: "Você não participa deste feedback." };
  if (!staff.some((s) => s.id === alvoId)) return { erro: "Preceptor não faz parte deste feedback." };
  return { rodada };
}

export async function salvarFeedback(
  roundId: string,
  alvoId: string,
  _: EstadoRodada,
  dados: FormData,
): Promise<EstadoRodada> {
  const residente = await exigirPermissao("desempenho.feedback_responder");
  const r = await rodadaDeFeedbackAberta(roundId, residente.id, alvoId);
  if ("erro" in r) return r;
  const { rodada } = r;

  const notas = lerNotasLikert(rodada.perguntas.length, (i) => dados.get(`q-${i}`));
  if ("faltando" in notas) return { erro: `Dê uma nota de 1 a 5 na dimensão ${notas.faltando}.` };
  const comentario = rodada.conteudo.permiteComentario ? lerComentario(dados.get("q-comentario")) : null;
  if (comentario && typeof comentario === "object") return comentario;

  await db.$transaction(async (tx) => {
    const resposta = await tx.formResponse.upsert({
      where: { roundId_respondentId_targetId: { roundId, respondentId: residente.id, targetId: alvoId } },
      create: { roundId, respondentId: residente.id, respondentRole: residente.perfil, targetId: alvoId, comment: comentario },
      update: { skipped: false, comment: comentario },
      select: { id: true },
    });
    await tx.formAnswer.deleteMany({ where: { responseId: resposta.id } });
    await tx.formAnswer.createMany({
      data: rodada.perguntas.map((p, i) => ({ responseId: resposta.id, questionId: p.id, score: notas.ok[i] })),
    });
  });
  const terminou = await finalizarSeCompleta(rodada);
  revalidar();
  return {
    ok: terminou
      ? "Feedback enviado. Todos responderam e a rodada foi finalizada."
      : "Feedback enviado. Você pode alterá-lo enquanto a rodada estiver aberta.",
  };
}

export async function naoAvaliarStaff(roundId: string, alvoId: string): Promise<EstadoRodada> {
  const residente = await exigirPermissao("desempenho.feedback_responder");
  const r = await rodadaDeFeedbackAberta(roundId, residente.id, alvoId);
  if ("erro" in r) return r;
  await db.$transaction(async (tx) => {
    const resposta = await tx.formResponse.upsert({
      where: { roundId_respondentId_targetId: { roundId, respondentId: residente.id, targetId: alvoId } },
      create: { roundId, respondentId: residente.id, respondentRole: residente.perfil, targetId: alvoId, skipped: true },
      update: { skipped: true, comment: null },
      select: { id: true },
    });
    await tx.formAnswer.deleteMany({ where: { responseId: resposta.id } });
  });
  const terminou = await finalizarSeCompleta(r.rodada);
  revalidar();
  return { ok: terminou ? "Registrado. Todos responderam e a rodada foi finalizada." : "Registrado: você optou por não avaliar." };
}

/**
 * Revela quem escreveu uma resposta do Feedback. Só a coordenação, em situação excepcional, com
 * justificativa; o acesso fica registrado na auditoria (inclusive a justificativa).
 */
export async function identificarAutorFeedback(
  respostaId: string,
  justificativa: string,
): Promise<{ erro?: string; autor?: string }> {
  const ator = await exigirPermissao("desempenho.identificar_autor");
  const texto = String(justificativa ?? "").trim();
  if (texto.length < 10) return { erro: "Descreva a justificativa (pelo menos 10 caracteres)." };

  const resposta = await db.formResponse.findUnique({
    where: { id: respostaId },
    select: { roundId: true, targetId: true, respondent: { select: { name: true } }, round: { select: { kind: true } } },
  });
  if (!resposta || resposta.round.kind !== "FEEDBACK") return { erro: "Resposta não encontrada." };

  await registrarAuditoria({
    atorId: ator.id,
    acao: "feedback.autor_identificado",
    entidade: "form_response",
    entidadeId: respostaId,
    resumo: { rodada: resposta.roundId, alvo: resposta.targetId, justificativa: texto.slice(0, 500) },
  });
  revalidatePath("/admin/auditoria");
  return { autor: resposta.respondent.name };
}

// ---------------------------------------------------------------------------
// Arquivar resultados (coordenação)
// ---------------------------------------------------------------------------

/**
 * Arquiva (ou desarquiva) uma rodada finalizada: ela sai das listas padrão da Avaliação e do
 * Feedback, inclusive do resultado de cada preceptor, e continua consultável no filtro "Arquivados".
 * Nada é apagado.
 */
export async function arquivarRodada(id: string, arquivar: boolean): Promise<EstadoRodada> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  const r = await db.formRound.updateMany({
    where: { id, status: "FINALIZED", archivedAt: arquivar ? null : { not: null } },
    data: arquivar ? { archivedAt: new Date(), archivedById: ator.id } : { archivedAt: null, archivedById: null },
  });
  if (r.count === 0) {
    return { erro: arquivar ? "Só é possível arquivar uma rodada finalizada e ainda não arquivada." : "Esta rodada não está arquivada." };
  }
  await registrarAuditoria({
    atorId: ator.id,
    acao: arquivar ? "rodada.arquivada" : "rodada.desarquivada",
    entidade: "form_round",
    entidadeId: id,
  });
  revalidar();
  return { ok: arquivar ? "Resultados arquivados." : "Resultados desarquivados." };
}

/**
 * Exclui uma rodada (Avaliação ou Feedback) de vez: a rodada, todas as respostas e comentários e,
 * na Avaliação com notas publicadas, a nota Ético-profissional que ela levou ao Histórico daquele
 * quadrimestre. Não pode ser desfeito; fica registrado na auditoria (só contagens).
 */
export async function excluirRodada(id: string): Promise<EstadoRodada> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  const rodada = await db.formRound.findUnique({
    where: { id },
    select: {
      kind: true,
      termId: true,
      gradesPublishedAt: true,
      term: { select: { academicYear: true, number: true } },
      _count: { select: { responses: true } },
    },
  });
  if (!rodada) return { erro: "Rodada não encontrada." };

  const notasApagadas = await db.$transaction(async (tx) => {
    let apagadas = 0;
    if (rodada.kind === "EVALUATION" && rodada.gradesPublishedAt) {
      const r = await tx.termGrade.updateMany({
        where: { termId: rodada.termId, ethical: { not: null } },
        data: { ethical: null, updatedById: ator.id },
      });
      apagadas = r.count;
      // Linhas que ficaram sem nenhuma nota deixam de existir.
      await tx.termGrade.deleteMany({
        where: { termId: rodada.termId, coordinatorExam: null, sbaExam: null, practical: null, ethical: null },
      });
    }
    await tx.formRound.delete({ where: { id } });
    return apagadas;
  });

  await registrarAuditoria({
    atorId: ator.id,
    acao: "rodada.excluida",
    entidade: "form_round",
    entidadeId: id,
    resumo: {
      tipo: rodada.kind,
      ano: rodada.term.academicYear,
      numero: rodada.term.number,
      respostas: rodada._count.responses,
      notasEticasApagadas: notasApagadas,
    },
  });
  revalidar();
  return { ok: `${ROTULO_TIPO[rodada.kind]} excluída.` };
}
