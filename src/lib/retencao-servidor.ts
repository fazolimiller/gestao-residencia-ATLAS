import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { apagarObjetos } from "@/lib/armazenamento";
import { hojeBrasil } from "@/lib/datas";
import { contaExpirou, diaDoLimite, instanteDoLimite, limiteDeRetencao, trabalhoExpirou } from "@/lib/retencao";

/** Dia já conferido neste processo: depois da primeira vez, nem consulta o banco. */
let diaConferido: string | null = null;

/**
 * Aplica a retenção de dados (5 anos, ver `src/lib/retencao.ts`) uma vez por dia, no primeiro acesso.
 * Não há agendador no Cloud Run; por isso roda no acesso, como a virada do ano. A linha em
 * `retention_run` (chave = dia) garante uma só execução por dia, mesmo com várias instâncias.
 */
export async function aplicarRetencaoSePreciso(hoje = hojeBrasil()): Promise<void> {
  if (diaConferido === hoje) return;
  try {
    await db.retentionRun.create({ data: { day: hoje } });
  } catch (e) {
    // Outra instância (ou um acesso anterior) já rodou hoje.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      diaConferido = hoje;
      return;
    }
    throw e;
  }
  diaConferido = hoje;
  const resumo = await excluirDadosVencidos(hoje);
  await db.retentionRun.update({ where: { day: hoje }, data: { summary: resumo } });
}

/**
 * Exclui o que passou do prazo. A ordem importa por causa das chaves estrangeiras: primeiro os
 * registros, depois os trabalhos e, por fim, as contas encerradas (que só saem quando não restar
 * nada ligado a elas). Arquivos no armazenamento são apagados depois do banco.
 */
export async function excluirDadosVencidos(hoje: string): Promise<Record<string, number>> {
  const limiteIso = limiteDeRetencao(hoje);
  const limite = instanteDoLimite(limiteIso);
  const dia = diaDoLimite(limiteIso);
  const resumo: Record<string, number> = {};
  const contar = (chave: string, n: number) => {
    if (n > 0) resumo[chave] = n;
  };

  // Escalas, folgas, avisos e notificações (pela data do evento ou do registro).
  contar("plantoes", (await db.shift.deleteMany({ where: { date: { lt: dia } } })).count);
  contar("escalasDiarias", (await db.dailyAssignment.deleteMany({ where: { date: { lt: dia } } })).count);
  contar("estagios", (await db.rotation.deleteMany({ where: { endDate: { lt: dia } } })).count);
  contar("folgas", (await db.leaveRequest.deleteMany({ where: { endDate: { lt: dia } } })).count);
  contar("publicacoesDeEscala", (await db.schedulePublication.deleteMany({ where: { publishedAt: { lt: limite } } })).count);
  contar("avisos", (await db.announcement.deleteMany({ where: { publishedAt: { lt: limite } } })).count);
  contar("notificacoes", (await db.notification.deleteMany({ where: { createdAt: { lt: limite } } })).count);

  // Desempenho: notas, rodadas de Avaliação e Feedback (com as respostas), ocorrências e faltas.
  contar("notas", (await db.termGrade.deleteMany({ where: { updatedAt: { lt: limite } } })).count);
  contar("rodadas", (await db.formRound.deleteMany({ where: { openedAt: { lt: limite } } })).count);
  const anexos = await db.occurrenceAttachment.findMany({
    where: { occurrence: { createdAt: { lt: limite } } },
    select: { storageKey: true },
  });
  contar("ocorrencias", (await db.occurrence.deleteMany({ where: { createdAt: { lt: limite } } })).count);
  contar("faltasEAtrasos", (await db.attendanceRecord.deleteMany({ where: { createdAt: { lt: limite } } })).count);

  // Científico: só trabalhos sem nenhuma atividade desde o limite (os em andamento ficam).
  const trabalhos = await db.project.findMany({
    where: { updatedAt: { lt: limite } },
    select: {
      id: true,
      updatedAt: true,
      updates: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
      documents: { orderBy: { updatedAt: "desc" }, take: 1, select: { updatedAt: true } },
    },
  });
  const vencidos = trabalhos
    .filter((t) =>
      trabalhoExpirou(
        { atualizadoEm: t.updatedAt, ultimaAtividade: t.updates[0]?.createdAt ?? null, ultimoDocumento: t.documents[0]?.updatedAt ?? null },
        limite,
      ),
    )
    .map((t) => t.id);
  const arquivosDosTrabalhos = vencidos.length
    ? await db.document.findMany({
        where: { OR: [{ projectId: { in: vencidos } }, { production: { projectId: { in: vencidos } } }] },
        select: { storageKey: true },
      })
    : [];
  contar("trabalhos", (await db.project.deleteMany({ where: { id: { in: vencidos } } })).count);
  // Nos trabalhos que ficam, o histórico antigo sai.
  contar("historicoDeTrabalhos", (await db.projectUpdate.deleteMany({ where: { createdAt: { lt: limite } } })).count);

  // Auditoria e registros técnicos da própria rotina.
  contar("auditoria", (await db.auditLog.deleteMany({ where: { createdAt: { lt: limite } } })).count);
  await db.retentionRun.deleteMany({ where: { day: { lt: limiteIso } } });

  // Contas encerradas há mais de 5 anos. Uma conta ainda ligada a algo que fica (ex.: documento da
  // Biblioteca, ocorrência recente) não sai agora; a rotina tenta de novo nos próximos dias.
  const candidatas = await db.user.findMany({
    where: {
      OR: [
        { active: false, deactivatedAt: { lt: limite } },
        { active: true, role: "GRADUATE", residentProfile: { endDate: { lt: dia } } },
      ],
    },
    select: { id: true, active: true, deactivatedAt: true, role: true, residentProfile: { select: { endDate: true } } },
  });
  let contas = 0;
  let contasMantidas = 0;
  for (const c of candidatas) {
    const expirou = contaExpirou(
      { ativa: c.active, desativadaEm: c.deactivatedAt, egresso: c.role === "GRADUATE", conclusao: c.residentProfile?.endDate ?? null },
      limite,
      dia,
    );
    if (!expirou) continue;
    try {
      await db.user.delete({ where: { id: c.id } });
      contas += 1;
    } catch {
      contasMantidas += 1;
    }
  }
  contar("contas", contas);
  contar("contasAindaLigadas", contasMantidas);

  // Arquivos por último: se o armazenamento falhar, o banco já está limpo e o arquivo fica órfão
  // (sem link), em vez de um registro apontando para um arquivo apagado.
  const chaves = [...anexos, ...arquivosDosTrabalhos].map((a) => a.storageKey);
  try {
    await apagarObjetos(chaves);
    contar("arquivos", chaves.filter(Boolean).length);
  } catch (e) {
    console.error("Retenção: falha ao apagar arquivos:", e instanceof Error ? e.message : e);
    contar("arquivosNaoApagados", chaves.filter(Boolean).length);
  }

  if (Object.keys(resumo).length > 0) {
    await db.auditLog.create({
      data: { actorId: null, action: "retencao.aplicada", entity: "retention_run", entityId: hoje, summary: { limite: limiteIso, ...resumo } },
    });
  }
  return resumo;
}
