import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { apagarObjetos } from "@/lib/armazenamento";
import { hojeBrasil } from "@/lib/datas";
import { diaDoLimite, instanteDoLimite, limiteDeRetencao } from "@/lib/retencao";

/** Dia já conferido neste processo: depois da primeira vez, nem consulta o banco. */
let diaConferido: string | null = null;

/**
 * Aplica a retenção de dados (10 anos, ver `src/lib/retencao.ts`) uma vez por dia, no primeiro acesso.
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
 * Exclui os registros que passaram do prazo. Cadastros das pessoas, trabalhos científicos e
 * Biblioteca não têm prazo: só saem quando alguém os exclui. Os anexos das ocorrências e das trocas
 * saem junto com elas, depois do banco.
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
  // Trocas (pela data do pedido), com os anexos.
  const anexosTrocas = await db.swapRequestAttachment.findMany({
    where: { request: { createdAt: { lt: limite } } },
    select: { storageKey: true },
  });
  contar("trocas", (await db.swapRequest.deleteMany({ where: { createdAt: { lt: limite } } })).count);
  contar("avisos", (await db.announcement.deleteMany({ where: { publishedAt: { lt: limite } } })).count);
  contar("notificacoes", (await db.notification.deleteMany({ where: { createdAt: { lt: limite } } })).count);
  // Notificações com validade (ex.: Feedback finalizado, 6 meses) saem assim que vencem.
  contar("notificacoesVencidas", (await db.notification.deleteMany({ where: { expiresAt: { lt: new Date() } } })).count);

  // Desempenho: notas, rodadas de Avaliação e Feedback (com as respostas), ocorrências e faltas.
  contar("notas", (await db.termGrade.deleteMany({ where: { updatedAt: { lt: limite } } })).count);
  contar("rodadas", (await db.formRound.deleteMany({ where: { openedAt: { lt: limite } } })).count);
  const anexos = await db.occurrenceAttachment.findMany({
    where: { occurrence: { createdAt: { lt: limite } } },
    select: { storageKey: true },
  });
  contar("ocorrencias", (await db.occurrence.deleteMany({ where: { createdAt: { lt: limite } } })).count);
  contar("faltasEAtrasos", (await db.attendanceRecord.deleteMany({ where: { createdAt: { lt: limite } } })).count);

  // Científico (trabalhos, histórico, produções e arquivos), Biblioteca e cadastros ficam sem prazo:
  // só saem quando alguém os exclui.

  // Auditoria e registros técnicos da própria rotina.
  contar("auditoria", (await db.auditLog.deleteMany({ where: { createdAt: { lt: limite } } })).count);
  await db.retentionRun.deleteMany({ where: { day: { lt: limiteIso } } });

  // Arquivos por último: se o armazenamento falhar, o banco já está limpo e o arquivo fica órfão
  // (sem link), em vez de um registro apontando para um arquivo apagado.
  const chaves = [...anexos, ...anexosTrocas].map((a) => a.storageKey);
  try {
    await apagarObjetos(chaves);
    contar("anexos", chaves.filter(Boolean).length);
  } catch (e) {
    console.error("Retenção: falha ao apagar arquivos:", e instanceof Error ? e.message : e);
    contar("anexosNaoApagados", chaves.filter(Boolean).length);
  }

  if (Object.keys(resumo).length > 0) {
    await db.auditLog.create({
      data: { actorId: null, action: "retencao.aplicada", entity: "retention_run", entityId: hoje, summary: { limite: limiteIso, ...resumo } },
    });
  }
  return resumo;
}
