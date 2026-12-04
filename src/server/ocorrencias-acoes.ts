"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirPermissao } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/audit";
import { apagarObjetos, armazenamento, novaChave } from "@/lib/armazenamento";
import { nomeDeArquivoSeguro } from "@/lib/cientifico/arquivos";
import { db } from "@/lib/db";
import { hojeBrasil, paraDiaCalendario } from "@/lib/datas";
import { idsPorPerfil, notificar } from "@/lib/notificacoes";
import {
  formatarProtocolo,
  LIMITES_OCORRENCIA,
  MIN_JUSTIFICATIVA_IDENTIFICAR,
  validarAnexos,
  validarOcorrencia,
} from "@/lib/ocorrencias/regras";

export type EstadoOcorrencia = { erro?: string; ok?: string };

function revalidar() {
  revalidatePath("/desempenho/ocorrencias", "layout");
  revalidatePath("/");
}

const texto = (dados: FormData, campo: string) => {
  const v = dados.get(campo);
  return typeof v === "string" ? v : "";
};

/** Residente ou preceptor envia uma ocorrência à coordenação (com até 3 anexos). */
export async function enviarOcorrencia(_: EstadoOcorrencia, dados: FormData): Promise<EstadoOcorrencia> {
  const autor = await exigirPermissao("ocorrencia.enviar");
  const hoje = hojeBrasil();

  const lido = validarOcorrencia(
    {
      envolvidoId: texto(dados, "envolvido"),
      outras: texto(dados, "outras"),
      data: texto(dados, "data"),
      local: texto(dados, "local"),
      relato: texto(dados, "relato"),
      anonima: dados.get("anonima") === "1",
    },
    autor.id,
    hoje,
  );
  if ("erro" in lido) return { erro: lido.erro };
  const o = lido.ok;

  if (o.envolvidoId) {
    const envolvido = await db.user.findFirst({ where: { id: o.envolvidoId, active: true }, select: { id: true } });
    if (!envolvido) return { erro: "Escolha uma pessoa cadastrada no sistema." };
  }

  // Anexos: lidos, validados (inclusive o conteúdo) e guardados antes de gravar a ocorrência.
  const arquivos = dados.getAll("anexos").filter((a): a is File => a instanceof File && a.size > 0);
  if (arquivos.length > LIMITES_OCORRENCIA.anexos) return { erro: `Envie no máximo ${LIMITES_OCORRENCIA.anexos} anexos.` };
  const conteudos = await Promise.all(arquivos.map(async (a) => Buffer.from(await a.arrayBuffer())));
  const anexos = validarAnexos(
    arquivos.map((a, i) => ({ nome: a.name, tamanho: a.size, inicio: new Uint8Array(conteudos[i].subarray(0, 8)) })),
  );
  if ("erro" in anexos) return { erro: anexos.erro };

  const guardados: { chave: string; nome: string; tipo: string; tamanho: number }[] = [];
  try {
    for (const [i, a] of anexos.ok.entries()) {
      const chave = novaChave("ocorrencias");
      await armazenamento().guardar(chave, conteudos[i], a.tipo);
      guardados.push({ chave, nome: nomeDeArquivoSeguro(a.nome), tipo: a.tipo, tamanho: conteudos[i].length });
    }
  } catch {
    await apagarObjetos(guardados.map((g) => g.chave)).catch(() => undefined);
    return { erro: "Não foi possível guardar os anexos. Tente de novo." };
  }

  const ano = Number(hoje.slice(0, 4));
  let protocolo: string;
  let id: string;
  try {
    ({ protocolo, id } = await db.$transaction(async (tx) => {
      // Próximo número do ano, de forma atômica (duas pessoas enviando ao mesmo tempo não repetem o protocolo).
      const [{ last }] = await tx.$queryRaw<{ last: number }[]>`
        INSERT INTO "occurrence_counter" ("year", "last") VALUES (${ano}, 1)
        ON CONFLICT ("year") DO UPDATE SET "last" = "occurrence_counter"."last" + 1
        RETURNING "last"`;
      const protocolo = formatarProtocolo(ano, Number(last));
      const criada = await tx.occurrence.create({
        data: {
          protocol: protocolo,
          reporterId: autor.id,
          involvedId: o.envolvidoId,
          anonymous: o.anonima,
          otherPeople: o.outras,
          occurredOn: paraDiaCalendario(o.data)!,
          location: o.local,
          report: o.relato,
          attachments: {
            create: guardados.map((g) => ({ storageKey: g.chave, fileName: g.nome, mimeType: g.tipo, sizeBytes: g.tamanho })),
          },
        },
        select: { id: true },
      });
      return { protocolo, id: criada.id };
    }));
  } catch {
    await apagarObjetos(guardados.map((g) => g.chave)).catch(() => undefined);
    return { erro: "Não foi possível enviar a ocorrência. Tente de novo." };
  }

  // A coordenação é avisada sem o conteúdo (só o protocolo); a pessoa envolvida não é avisada.
  await notificar(await idsPorPerfil(["COORDINATOR"]), {
    tipo: "OCCURRENCE_CREATED",
    mensagem: `Nova ocorrência ${protocolo} aguardando resposta.`,
    link: `/desempenho/ocorrencias/${id}`,
  });
  revalidar();
  redirect(`/desempenho/ocorrencias/${id}?enviada=1`);
}

/** Quem enviou cancela a ocorrência, enquanto não houver resposta. */
export async function cancelarOcorrencia(id: string): Promise<EstadoOcorrencia> {
  const autor = await exigirPermissao("ocorrencia.enviar");
  const r = await db.occurrence.updateMany({
    where: { id, reporterId: autor.id, status: "OPEN" },
    data: { status: "CANCELLED", cancelledAt: new Date() },
  });
  if (r.count === 0) return { erro: "Só é possível cancelar uma ocorrência sua que ainda não foi respondida." };
  revalidar();
  return { ok: "Ocorrência cancelada." };
}

/** A coordenação responde uma única vez; a resposta fecha a ocorrência e não pode ser editada. */
export async function responderOcorrencia(id: string, _: EstadoOcorrencia, dados: FormData): Promise<EstadoOcorrencia> {
  const coordenador = await exigirPermissao("ocorrencia.responder");
  const resposta = texto(dados, "resposta").trim();
  if (resposta.length < LIMITES_OCORRENCIA.resposta.min) return { erro: "Escreva a resposta." };
  if (resposta.length > LIMITES_OCORRENCIA.resposta.max) {
    return { erro: `A resposta deve ter no máximo ${LIMITES_OCORRENCIA.resposta.max} caracteres.` };
  }

  const r = await db.occurrence.updateMany({
    where: { id, status: "OPEN" },
    data: { status: "ANSWERED", response: resposta, respondedById: coordenador.id, respondedAt: new Date() },
  });
  if (r.count === 0) return { erro: "Esta ocorrência já foi respondida ou cancelada." };

  const oc = await db.occurrence.findUniqueOrThrow({ where: { id }, select: { protocol: true, reporterId: true } });
  await notificar([oc.reporterId], {
    tipo: "OCCURRENCE_ANSWERED",
    mensagem: `Sua ocorrência ${oc.protocol} foi respondida pela coordenação.`,
    link: `/desempenho/ocorrencias/${id}`,
  });
  // Auditoria sem o conteúdo (dado sensível): só o protocolo.
  await registrarAuditoria({
    atorId: coordenador.id,
    acao: "ocorrencia.respondida",
    entidade: "occurrence",
    entidadeId: id,
    resumo: { protocolo: oc.protocol },
  });
  revalidar();
  return { ok: "Resposta enviada. A ocorrência foi fechada." };
}

/**
 * Revela quem enviou uma ocorrência anônima. Só a coordenação, em situação excepcional, com
 * justificativa; o acesso fica registrado na auditoria (inclusive a justificativa) antes de revelar.
 */
export async function identificarAutorOcorrencia(id: string, justificativa: string): Promise<{ erro?: string; autor?: string }> {
  const coordenador = await exigirPermissao("ocorrencia.responder");
  const motivo = String(justificativa ?? "").trim();
  if (motivo.length < MIN_JUSTIFICATIVA_IDENTIFICAR) {
    return { erro: `Descreva a justificativa (pelo menos ${MIN_JUSTIFICATIVA_IDENTIFICAR} caracteres).` };
  }
  const oc = await db.occurrence.findUnique({
    where: { id },
    select: { protocol: true, anonymous: true, reporter: { select: { name: true } } },
  });
  if (!oc || !oc.anonymous) return { erro: "Ocorrência anônima não encontrada." };

  await registrarAuditoria({
    atorId: coordenador.id,
    acao: "ocorrencia.autor_identificado",
    entidade: "occurrence",
    entidadeId: id,
    resumo: { protocolo: oc.protocol, justificativa: motivo.slice(0, 500) },
  });
  revalidatePath("/admin/auditoria");
  return { autor: oc.reporter.name };
}
