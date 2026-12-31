"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirPermissao } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/audit";
import { db } from "@/lib/db";
import { idsPorPerfil, notificar } from "@/lib/notificacoes";
import type { Prisma } from "@/generated/prisma/client";
import { hojeBrasil, paraDiaCalendario } from "@/lib/datas";
import {
  calcularNotasEticas,
  carregarRodada,
  copiasPossiveis,
  mediasAnteriores,
  participantesDaAvaliacao,
  participantesDoFeedback,
  respostasAguardandoJulgamento,
  type RodadaCompleta,
} from "@/lib/desempenho/rodadas-consultas";
import {
  gravaPratica,
  julgamentoAberto,
  julgamentoAoSalvarAvaliacao,
  lerComentario,
  lerNotasAvaliacao,
  lerRespostas,
  motivoParaNaoFinalizarFeedback,
  motivoParaNaoPublicarNotas,
  proximoPendente,
} from "@/lib/desempenho/rodadas";
import { ANOS_RESIDENTE } from "@/lib/desempenho/notas";
import {
  anosOferecidos,
  fimDoAvisoFeedback,
  formatarNota,
  lerChavePeriodo,
  lerNota,
  nomeDoPeriodo,
  rotuloAnoResidencia,
  rotuloPeriodo,
} from "@/lib/desempenho/regras";
import { aceitaNaoObservei, ROTULO_TIPO, type TipoFormulario } from "@/lib/desempenho/formularios";

export type EstadoRodada = { erro?: string; ok?: string };

function revalidar() {
  revalidatePath("/desempenho", "layout");
  revalidatePath("/");
}

// ---------------------------------------------------------------------------
// Abrir e finalizar (coordenação)
// ---------------------------------------------------------------------------

/**
 * Abre a rodada do formulário em um período (quadrimestre na Avaliação, semestre no Feedback), com
 * a versão em uso e um prazo.
 */
export async function abrirRodada(tipo: TipoFormulario, _: EstadoRodada, dados: FormData): Promise<EstadoRodada> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  if (tipo !== "EVALUATION" && tipo !== "FEEDBACK") return { erro: "Formulário inválido." };
  const hoje = hojeBrasil();

  const chave = lerChavePeriodo(tipo, String(dados.get("periodo") ?? ""));
  // Como na tela de Quadrimestres: do ano da residência atual aos cinco seguintes.
  const permitido = chave && anosOferecidos(hoje).includes(chave.anoResidencia);
  if (!chave || !permitido) return { erro: `Escolha um ${nomeDoPeriodo(tipo)} do ano atual ou dos próximos anos.` };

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

  const rotulo = `${rotuloPeriodo(tipo, chave.numero)} de ${rotuloAnoResidencia(chave.anoResidencia)}`;
  const criada = await db.$transaction(async (tx) => {
    const existente = await tx.formRound.findUnique({
      where: { academicYear_period_kind: { academicYear: chave.anoResidencia, period: chave.numero, kind: tipo } },
      select: { id: true },
    });
    if (existente) return null;
    // A Avaliação fica ligada ao quadrimestre (as notas Ético-profissional vão para ele); o Feedback,
    // semestral, não.
    const termo =
      tipo === "EVALUATION"
        ? await tx.academicTerm.upsert({
            where: { academicYear_number: { academicYear: chave.anoResidencia, number: chave.numero } },
            create: { academicYear: chave.anoResidencia, number: chave.numero, createdById: ator.id },
            update: {},
            select: { id: true },
          })
        : null;
    return tx.formRound.create({
      data: {
        termId: termo?.id ?? null,
        academicYear: chave.anoResidencia,
        period: chave.numero,
        kind: tipo,
        versionId: versao.id,
        deadline: prazo,
        openedById: ator.id,
      },
      select: { id: true },
    });
  });
  if (!criada) return { erro: `${tipo === "EVALUATION" ? "A Avaliação" : "O Feedback"} do ${rotulo} já foi aberto.` };

  await registrarAuditoria({
    atorId: ator.id,
    acao: "rodada.aberta",
    entidade: "form_round",
    entidadeId: criada.id,
    resumo: { tipo, ano: chave.anoResidencia, numero: chave.numero, versao: versao.version, prazo: prazoTexto },
  });
  revalidar();
  return { ok: `${ROTULO_TIPO[tipo]} do ${rotulo} aberto (formulário versão ${versao.version}).` };
}

/**
 * Feedback finalizado: o staff (preceptores e coordenação, menos quem finalizou) recebe um aviso no
 * sino de que o resultado já pode ser visto. O aviso some sozinho depois de 6 meses.
 */
async function avisarFeedbackFinalizado(id: string, finalizadorId: string) {
  const rodada = await carregarRodada(id, hojeBrasil());
  if (!rodada) return;
  const staff = await idsPorPerfil(["COORDINATOR", "PRECEPTOR"]);
  await notificar(
    staff.filter((s) => s !== finalizadorId),
    {
      tipo: "FEEDBACK_FINALIZED",
      mensagem: `O Feedback do ${rodada.rotulo} foi finalizado: o seu resultado já pode ser visto.`,
      link: "/desempenho/feedback",
      expiraEm: fimDoAvisoFeedback(new Date()),
    },
  );
}

/**
 * A coordenação finaliza a rodada. Na Avaliação, pode ser antes de todos responderem. No Feedback, só
 * depois de aprovar ou invalidar cada resposta recebida; ao finalizar, cada preceptor passa a ver o
 * próprio resultado.
 */
export async function finalizarRodada(id: string): Promise<EstadoRodada> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  let ehFeedback = false;
  const erro = await db.$transaction(async (tx) => {
    const rodada = await tx.formRound.findUnique({ where: { id }, select: { kind: true, status: true } });
    if (!rodada) return "Rodada não encontrada.";
    if (rodada.status !== "OPEN") return "Esta rodada já está finalizada.";
    if (rodada.kind === "FEEDBACK") {
      const aguardando = await tx.formResponse.count({ where: { roundId: id, skipped: false, review: "PENDING" } });
      const motivo = motivoParaNaoFinalizarFeedback(aguardando);
      if (motivo) return motivo;
    }
    const r = await tx.formRound.updateMany({
      where: { id, status: "OPEN" },
      data: { status: "FINALIZED", finalizedAt: new Date(), finalizedById: ator.id },
    });
    ehFeedback = rodada.kind === "FEEDBACK";
    return r.count === 0 ? "Esta rodada já está finalizada." : null;
  });
  if (erro) return { erro };
  await registrarAuditoria({ atorId: ator.id, acao: "rodada.finalizada", entidade: "form_round", entidadeId: id });
  if (ehFeedback) await avisarFeedbackFinalizado(id, ator.id);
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

/**
 * Avaliação: se todos responderam sobre todos, a rodada termina sozinha. O Feedback nunca termina
 * sozinho: a coordenação precisa julgar as respostas e finalizar.
 */
async function finalizarSeCompleta(rodada: RodadaCompleta) {
  if (rodada.tipo !== "EVALUATION") return false;
  const { progresso } = await participantesDaAvaliacao(rodada, hojeBrasil());
  if (!progresso.completa) return false;
  await db.formRound.updateMany({
    where: { id: rodada.id, status: "OPEN" },
    data: { status: "FINALIZED", finalizedAt: new Date() },
  });
  return true;
}

/**
 * Julgamento de uma resposta da Avaliação ao ser gravada ou alterada: a da coordenação já entra
 * aprovada (por quem respondeu); a do preceptor volta a aguardar a coordenação.
 */
function julgamentoDaAvaliacao(avaliador: { id: string; perfil: string }) {
  const review = julgamentoAoSalvarAvaliacao(avaliador.perfil);
  return review === "APPROVED"
    ? { review, reviewedAt: new Date(), reviewedById: avaliador.id }
    : { review, reviewedAt: null, reviewedById: null };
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

  const notas = lerNotasAvaliacao(rodada.perguntas.length, (i) => dados.get(`q-${i}`));
  if ("faltando" in notas) return { erro: `Dê uma nota de 1 a 10 na pergunta ${notas.faltando}.` };
  const comentario = rodada.conteudo.permiteComentario ? lerComentario(dados.get("q-comentario")) : null;
  if (comentario && typeof comentario === "object") return comentario;

  const julgamento = julgamentoDaAvaliacao(avaliador);
  await db.$transaction(async (tx) => {
    const resposta = await tx.formResponse.upsert({
      where: { roundId_respondentId_targetId: { roundId, respondentId: avaliador.id, targetId: residenteId } },
      create: {
        roundId,
        respondentId: avaliador.id,
        respondentRole: avaliador.perfil,
        targetId: residenteId,
        comment: comentario,
        ...julgamento,
      },
      // Responder o formulário substitui uma média mantida.
      update: {
        respondentRole: avaliador.perfil,
        skipped: false,
        comment: comentario,
        keptScore: null,
        keptFromId: null,
        keptById: null,
        ...julgamento,
      },
      select: { id: true },
    });
    await tx.formAnswer.deleteMany({ where: { responseId: resposta.id } });
    await tx.formAnswer.createMany({
      data: rodada.perguntas.map((p, i) => ({ responseId: resposta.id, questionId: p.id, score: notas.ok[i] })),
    });
  });
  const terminou = await finalizarSeCompleta(rodada);
  revalidar();
  // "Salvar e ir para o próximo": abre o próximo residente pendente (ou a lista, se não falta ninguém).
  if (dados.get("seguir") === "proximo") {
    const proximo = terminou ? null : await proximoResidentePendente(rodada, avaliador.id, residenteId);
    redirect(`/desempenho/avaliacao/${roundId}${proximo ? `/${proximo}` : ""}?salvo=${residenteId}`);
  }
  return {
    ok: terminou
      ? "Avaliação salva. Todos responderam e a rodada foi finalizada."
      : "Avaliação salva. Você pode alterá-la enquanto a rodada estiver aberta.",
  };
}

/** Próximo residente que o avaliador ainda não avaliou, na ordem da lista (R1, R2, R3). */
async function proximoResidentePendente(rodada: RodadaCompleta, avaliadorId: string, atual: string) {
  const [{ residentes }, feitas] = await Promise.all([
    participantesDaAvaliacao(rodada, hojeBrasil()),
    db.formResponse.findMany({ where: { roundId: rodada.id, respondentId: avaliadorId }, select: { targetId: true } }),
  ]);
  const ordem = ANOS_RESIDENTE.flatMap((ano) => residentes.filter((r) => r.anoResidente === ano))
    .map((r) => r.id)
    .filter((id) => id !== avaliadorId);
  const respondidos = new Set(feitas.map((f) => f.targetId));
  return proximoPendente(ordem, new Set(ordem.filter((id) => !respondidos.has(id))), atual);
}

/**
 * "Manter": grava como resposta desta rodada só a média da avaliação anterior mais recente que o
 * avaliador fez ao residente (sem notas por pergunta, que podem ter mudado de uma versão do formulário
 * para outra). Enquanto a rodada estiver aberta, responder o formulário substitui a média mantida.
 */
export async function manterMediaAnterior(roundId: string, residenteId: string): Promise<EstadoRodada> {
  const avaliador = await exigirPermissao("desempenho.avaliar");
  if (avaliador.id === residenteId) return { erro: "Ninguém avalia a si mesmo." };
  const r = await rodadaDeAvaliacaoAberta(roundId, residenteId);
  if ("erro" in r) return r;
  const anterior = (await mediasAnteriores(r.rodada, avaliador.id, [residenteId])).get(residenteId);
  if (!anterior) return { erro: "Não há avaliação anterior sua para este residente." };

  const julgamento = julgamentoDaAvaliacao(avaliador);
  await db.$transaction(async (tx) => {
    const resposta = await tx.formResponse.upsert({
      where: { roundId_respondentId_targetId: { roundId, respondentId: avaliador.id, targetId: residenteId } },
      create: {
        roundId,
        respondentId: avaliador.id,
        respondentRole: avaliador.perfil,
        targetId: residenteId,
        keptScore: anterior.media,
        keptFromId: anterior.rodadaId,
        ...julgamento,
      },
      update: {
        respondentRole: avaliador.perfil,
        skipped: false,
        comment: null,
        keptScore: anterior.media,
        keptFromId: anterior.rodadaId,
        keptById: null,
        ...julgamento,
      },
      select: { id: true },
    });
    await tx.formAnswer.deleteMany({ where: { responseId: resposta.id } });
  });
  const terminou = await finalizarSeCompleta(r.rodada);
  revalidar();
  const media = formatarNota(anterior.media);
  return {
    ok: terminou
      ? `Média ${media} mantida. Todos responderam e a rodada foi finalizada.`
      : `Média ${media} mantida (${anterior.rotulo}).`,
  };
}

/**
 * A coordenação copia, no lugar dos preceptores, a média da avaliação anterior de cada um: de todos, de
 * um preceptor ou de um preceptor para um residente. Só preenche o que está pendente (nunca sobrescreve
 * uma resposta). Já entra aprovada, por decisão de quem copiou; enquanto a rodada estiver aberta, o
 * preceptor ainda pode responder o formulário, que substitui a cópia e volta a aguardar julgamento.
 */
export async function copiarMediasAnteriores(
  roundId: string,
  avaliadorId: string | null,
  residenteId: string | null,
): Promise<EstadoRodada> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  const hoje = hojeBrasil();
  const rodada = await carregarRodada(roundId, hoje);
  if (!rodada || rodada.tipo !== "EVALUATION") return { erro: "Avaliação não encontrada." };
  if (rodada.finalizada) return { erro: "Esta avaliação já foi finalizada e não aceita mais respostas." };

  const copias = (await copiasPossiveis(rodada, hoje)).filter(
    (c) => (avaliadorId === null || c.avaliadorId === avaliadorId) && (residenteId === null || c.residenteId === residenteId),
  );
  if (copias.length === 0) return { erro: "Não há avaliação anterior para copiar: já respondida ou sem nota anterior." };

  const agora = new Date();
  const { count } = await db.formResponse.createMany({
    data: copias.map((c) => ({
      roundId,
      respondentId: c.avaliadorId,
      respondentRole: "PRECEPTOR" as const,
      targetId: c.residenteId,
      keptScore: c.anterior.media,
      keptFromId: c.anterior.rodadaId,
      keptById: ator.id,
      review: "APPROVED" as const,
      reviewedAt: agora,
      reviewedById: ator.id,
    })),
    // O preceptor respondeu neste meio tempo: vale a resposta dele.
    skipDuplicates: true,
  });
  await registrarAuditoria({
    atorId: ator.id,
    acao: "avaliacao.medias_copiadas",
    entidade: "form_round",
    entidadeId: roundId,
    resumo: { copiadas: count, preceptores: [...new Set(copias.map((c) => c.avaliadorId))] },
  });
  const terminou = await finalizarSeCompleta(rodada);
  revalidar();
  return {
    ok: `${count === 1 ? "1 média copiada" : `${count} médias copiadas`}.${terminou ? " Todos responderam e a rodada foi finalizada." : ""}`,
  };
}

export async function naoAvaliarResidente(roundId: string, residenteId: string): Promise<EstadoRodada> {
  const avaliador = await exigirPermissao("desempenho.avaliar");
  const r = await rodadaDeAvaliacaoAberta(roundId, residenteId);
  if ("erro" in r) return r;

  await db.$transaction(async (tx) => {
    const resposta = await tx.formResponse.upsert({
      where: { roundId_respondentId_targetId: { roundId, respondentId: avaliador.id, targetId: residenteId } },
      // Optar por não avaliar não tem o que julgar.
      create: {
        roundId,
        respondentId: avaliador.id,
        respondentRole: avaliador.perfil,
        targetId: residenteId,
        skipped: true,
        review: null,
      },
      update: { skipped: true, comment: null, keptScore: null, keptFromId: null, keptById: null, review: null, reviewedAt: null, reviewedById: null },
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
 * Publica no Histórico a nota Ético-profissional de cada residente (e a Prática, enquanto for provisória). A coordenação pode ajustar a
 * nota calculada; todo ajuste exige justificativa e fica na auditoria.
 */
export async function publicarNotasEticas(roundId: string, _: EstadoRodada, dados: FormData): Promise<EstadoRodada> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  const rodada = await carregarRodada(roundId, hojeBrasil());
  if (!rodada || rodada.tipo !== "EVALUATION") return { erro: "Avaliação não encontrada." };
  if (!rodada.finalizada) return { erro: "Finalize a avaliação antes de publicar as notas." };
  const bloqueio = motivoParaNaoPublicarNotas(await respostasAguardandoJulgamento(roundId));
  if (bloqueio) return { erro: bloqueio };

  const { dividida, linhas } = await calcularNotasEticas(rodada, hojeBrasil());
  if (dividida !== (dados.get("dividida") === "sim")) {
    return { erro: "A forma de calcular as notas mudou. Recarregue a página e confira antes de publicar." };
  }
  const gravar: { residenteId: string; anoResidente: "R1" | "R2" | "R3"; etica: number | null; pratica: number | null }[] = [];
  const ajustes: { residente: string; dimensao: string; calculada: number | null; final: number; justificativa: string }[] = [];
  let praticasMantidas = 0;

  /** Nota final de uma dimensão: a calculada ou a digitada (que, se diferente, exige justificativa). */
  const lerFinal = (
    residente: { id: string; nome: string },
    dimensao: "etica" | "pratica",
    calculada: number | null,
  ): { nota: number | null } | { erro: string } => {
    const sufixo = dimensao === "pratica" ? "-pratica" : "";
    const nome = dimensao === "pratica" ? "Prática" : "Ético-profissional";
    const texto = String(dados.get(`nota${sufixo}:${residente.id}`) ?? "").trim();
    if (texto === "") return { nota: calculada };
    const nota = lerNota(texto);
    if (nota === null) return { erro: `${residente.nome} (${nome}): informe uma nota de 0 a 10, com até duas casas decimais.` };
    if (calculada === null || Math.round(nota * 100) !== Math.round(calculada * 100)) {
      const justificativa = String(dados.get(`justificativa${sufixo}:${residente.id}`) ?? "").trim();
      if (justificativa.length < 5) {
        return {
          erro: `${residente.nome} (${nome}): a nota ${formatarNota(nota)} difere da calculada; escreva a justificativa do ajuste.`,
        };
      }
      ajustes.push({ residente: residente.id, dimensao, calculada, final: nota, justificativa: justificativa.slice(0, 500) });
    }
    return { nota };
  };

  for (const c of linhas) {
    const etica = lerFinal(c.residente, "etica", c.nota);
    if ("erro" in etica) return etica;
    let notaPratica: number | null = null;
    if (dividida) {
      const pratica = lerFinal(c.residente, "pratica", c.pratica);
      if ("erro" in pratica) return pratica;
      const atual = c.residente.notas?.pratica ?? null;
      if (pratica.nota !== null) {
        const substituir = dados.get(`substituir-pratica:${c.residente.id}`) === "sim";
        if (gravaPratica(pratica.nota, atual, substituir)) notaPratica = pratica.nota;
        else if (pratica.nota !== atual) praticasMantidas++;
      }
    }
    if (etica.nota === null && notaPratica === null) continue;
    gravar.push({ residenteId: c.residente.id, anoResidente: c.residente.anoResidente, etica: etica.nota, pratica: notaPratica });
  }
  if (gravar.length === 0) return { erro: "Não há notas para publicar: nenhum residente foi avaliado." };

  await db.$transaction(async (tx) => {
    const termo = await tx.academicTerm.findUniqueOrThrow({
      where: { academicYear_number: { academicYear: rodada.anoResidencia, number: rodada.numero } },
      select: { id: true },
    });
    for (const g of gravar) {
      const valores = {
        ...(g.etica !== null ? { ethical: g.etica } : {}),
        ...(g.pratica !== null ? { practical: g.pratica, practicalFromEvaluation: true } : {}),
        updatedById: ator.id,
      };
      await tx.termGrade.upsert({
        where: { termId_residentId: { termId: termo.id, residentId: g.residenteId } },
        create: { termId: termo.id, residentId: g.residenteId, residentYear: g.anoResidente, ...valores },
        update: valores,
      });
    }
    await tx.formRound.update({ where: { id: roundId }, data: { gradesPublishedAt: new Date(), gradesSplit: dividida } });
  });

  // Primeira publicação: cada residente com nota é avisado no sino (por 6 meses, como no Feedback).
  if (rodada.notasPublicadasEm === null) {
    await notificar(
      gravar.map((g) => g.residenteId),
      {
        tipo: "EVALUATION_PUBLISHED",
        mensagem: `A Avaliação do ${rodada.rotulo} foi concluída: veja no Histórico a sua nota, a média de cada pergunta e os comentários.`,
        link: "/desempenho/historico",
        expiraEm: fimDoAvisoFeedback(new Date()),
      },
    );
  }

  await registrarAuditoria({
    atorId: ator.id,
    acao: "nota_etica.publicada",
    entidade: "form_round",
    entidadeId: roundId,
    resumo: { residentes: gravar.length, ajustes, ...(dividida ? { praticasMantidas } : {}) },
  });
  revalidar();
  return {
    ok: `Notas ${dividida ? "Prática e Ético-profissional" : "Ético-profissional"} de ${gravar.length} residente(s) publicadas no Histórico${
      ajustes.length ? `, com ${ajustes.length} ajuste(s) registrado(s) na auditoria` : ""
    }.${praticasMantidas ? ` ${praticasMantidas} nota(s) Prática já lançada(s) foram mantidas.` : ""}`,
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

  const lidas = lerRespostas(rodada.perguntas, aceitaNaoObservei("FEEDBACK"), (i) => dados.get(`q-${i}`));
  if ("erro" in lidas) return { erro: lidas.erro };
  if ("faltando" in lidas) return { erro: `Marque uma opção na pergunta ${lidas.faltando} (de 1 a 5 ou N/A).` };
  const comentario = rodada.conteudo.permiteComentario ? lerComentario(dados.get("q-comentario")) : null;
  if (comentario && typeof comentario === "object") return comentario;

  // Alterar a resposta a devolve a "aguardando julgamento" (a coordenação julga a versão final).
  const aguardando = { review: "PENDING" as const, reviewedAt: null, reviewedById: null };
  await db.$transaction(async (tx) => {
    const resposta = await tx.formResponse.upsert({
      where: { roundId_respondentId_targetId: { roundId, respondentId: residente.id, targetId: alvoId } },
      create: {
        roundId,
        respondentId: residente.id,
        respondentRole: residente.perfil,
        targetId: alvoId,
        comment: comentario,
        ...aguardando,
      },
      update: { skipped: false, comment: comentario, ...aguardando },
      select: { id: true },
    });
    await tx.formAnswer.deleteMany({ where: { responseId: resposta.id } });
    await tx.formAnswer.createMany({
      // Nota: uma linha por pergunta (nota nula = N/A). Aberta: só quando escrita.
      data: rodada.perguntas.flatMap((p, i): Prisma.FormAnswerCreateManyInput[] => {
        const l = lidas.ok[i];
        if (p.tipo === "aberta") return l.texto ? [{ responseId: resposta.id, questionId: p.id, text: l.texto }] : [];
        return [{ responseId: resposta.id, questionId: p.id, score: l.nota }];
      }),
    });
  });
  revalidar();
  return { ok: "Feedback enviado. Você pode alterá-lo enquanto a rodada estiver aberta." };
}

export async function naoAvaliarStaff(roundId: string, alvoId: string): Promise<EstadoRodada> {
  const residente = await exigirPermissao("desempenho.feedback_responder");
  const r = await rodadaDeFeedbackAberta(roundId, residente.id, alvoId);
  if ("erro" in r) return r;
  // Optar por não avaliar descarta o que já tinha respondido sobre essa pessoa (não há o que julgar).
  const semJulgamento = { review: null, reviewedAt: null, reviewedById: null };
  await db.$transaction(async (tx) => {
    const resposta = await tx.formResponse.upsert({
      where: { roundId_respondentId_targetId: { roundId, respondentId: residente.id, targetId: alvoId } },
      create: {
        roundId,
        respondentId: residente.id,
        respondentRole: residente.perfil,
        targetId: alvoId,
        skipped: true,
        ...semJulgamento,
      },
      update: { skipped: true, comment: null, ...semJulgamento },
      select: { id: true },
    });
    await tx.formAnswer.deleteMany({ where: { responseId: resposta.id } });
  });
  revalidar();
  return { ok: "Registrado: você optou por não avaliar." };
}

/**
 * A coordenação aprova ou invalida uma resposta, no Feedback ou na Avaliação (por exemplo, com
 * comentário ofensivo). A invalidada sai inteira da nota e quem foi avaliado nunca a vê; ela continua
 * guardada, marcada. A decisão pode mudar enquanto o julgamento estiver aberto (`julgamentoAberto`).
 * No Feedback, ninguém vê quem respondeu.
 */
export async function julgarResposta(respostaId: string, julgamento: "APPROVED" | "INVALIDATED"): Promise<EstadoRodada> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  if (julgamento !== "APPROVED" && julgamento !== "INVALIDATED") return { erro: "Decisão inválida." };
  const resposta = await db.formResponse.findUnique({
    where: { id: respostaId },
    select: { roundId: true, skipped: true, round: { select: { kind: true, status: true, archivedAt: true } } },
  });
  if (!resposta || resposta.skipped) return { erro: "Resposta não encontrada." };
  const { kind, status, archivedAt } = resposta.round;
  if (!julgamentoAberto({ tipo: kind, finalizada: status !== "OPEN", arquivada: archivedAt !== null })) {
    return {
      erro:
        kind === "FEEDBACK"
          ? "Este feedback já foi finalizado; o julgamento não muda mais."
          : "Esta avaliação está arquivada; desarquive para mudar o julgamento.",
    };
  }

  await db.formResponse.update({
    where: { id: respostaId },
    data: { review: julgamento, reviewedAt: new Date(), reviewedById: ator.id },
  });
  const prefixo = kind === "FEEDBACK" ? "feedback" : "avaliacao";
  await registrarAuditoria({
    atorId: ator.id,
    acao: `${prefixo}.${julgamento === "APPROVED" ? "resposta_aprovada" : "resposta_invalidada"}`,
    entidade: "form_response",
    entidadeId: respostaId,
    // Sem o conteúdo nem quem respondeu.
    resumo: { aguardando: await respostasAguardandoJulgamento(resposta.roundId) },
  });
  revalidar();
  return { ok: julgamento === "APPROVED" ? "Resposta aprovada." : "Resposta invalidada: não entra no resultado." };
}

/**
 * Aprova de uma vez as respostas indicadas que ainda aguardam julgamento (a lista filtrada na tela,
 * por exemplo, só as sem texto). Respostas de outra rodada, já julgadas ou de quem optou por não
 * avaliar são ignoradas.
 */
export async function aprovarRespostasEmLote(roundId: string, ids: string[]): Promise<EstadoRodada> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  if (!Array.isArray(ids) || ids.length === 0) return { erro: "Nenhuma resposta para aprovar." };
  if (ids.length > 2000 || ids.some((id) => typeof id !== "string")) return { erro: "Lista de respostas inválida." };
  const rodada = await db.formRound.findUnique({ where: { id: roundId }, select: { kind: true, status: true, archivedAt: true } });
  if (!rodada) return { erro: "Rodada não encontrada." };
  if (!julgamentoAberto({ tipo: rodada.kind, finalizada: rodada.status !== "OPEN", arquivada: rodada.archivedAt !== null })) {
    return { erro: "O julgamento desta rodada não muda mais." };
  }
  const r = await db.formResponse.updateMany({
    where: { id: { in: ids }, roundId, skipped: false, review: "PENDING" },
    data: { review: "APPROVED", reviewedAt: new Date(), reviewedById: ator.id },
  });
  if (r.count === 0) return { erro: "Nenhuma das respostas aguardava julgamento." };
  await registrarAuditoria({
    atorId: ator.id,
    acao: `${rodada.kind === "FEEDBACK" ? "feedback" : "avaliacao"}.respostas_aprovadas_em_lote`,
    entidade: "form_round",
    entidadeId: roundId,
    resumo: { aprovadas: r.count, aguardando: await respostasAguardandoJulgamento(roundId) },
  });
  revalidar();
  return { ok: r.count === 1 ? "1 resposta aprovada." : `${r.count} respostas aprovadas.` };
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
 * na Avaliação com notas publicadas, as notas (Ético-profissional e Prática provisória) que ela levou ao Histórico daquele
 * quadrimestre. Não pode ser desfeito; fica registrado na auditoria (só contagens).
 */
export async function excluirRodada(id: string): Promise<EstadoRodada> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  const rodada = await db.formRound.findUnique({
    where: { id },
    select: {
      kind: true,
      termId: true,
      academicYear: true,
      period: true,
      gradesPublishedAt: true,
      _count: { select: { responses: true } },
    },
  });
  if (!rodada) return { erro: "Rodada não encontrada." };

  let praticasApagadas = 0;
  const notasApagadas = await db.$transaction(async (tx) => {
    let apagadas = 0;
    if (rodada.kind === "EVALUATION" && rodada.gradesPublishedAt && rodada.termId) {
      const r = await tx.termGrade.updateMany({
        where: { termId: rodada.termId, ethical: { not: null } },
        data: { ethical: null, ethicalRecovery: false, ethicalRecoveryGrade: null, updatedById: ator.id },
      });
      apagadas = r.count;
      // Só a Prática que veio da Avaliação; a digitada pela coordenação fica.
      const p = await tx.termGrade.updateMany({
        where: { termId: rodada.termId, practicalFromEvaluation: true },
        data: {
          practical: null,
          practicalFromEvaluation: false,
          practicalRecovery: false,
          practicalRecoveryGrade: null,
          updatedById: ator.id,
        },
      });
      praticasApagadas = p.count;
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
      ano: rodada.academicYear,
      numero: rodada.period,
      respostas: rodada._count.responses,
      notasEticasApagadas: notasApagadas,
      notasPraticasApagadas: praticasApagadas,
    },
  });
  revalidar();
  return { ok: `${ROTULO_TIPO[rodada.kind]} excluíd${rodada.kind === "EVALUATION" ? "a" : "o"}.` };
}
