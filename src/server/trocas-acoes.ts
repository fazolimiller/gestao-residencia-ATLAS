"use server";

import { revalidatePath } from "next/cache";
import { exigirPermissao } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/audit";
import { apagarObjetos, armazenamento, novaChave } from "@/lib/armazenamento";
import { nomeDeArquivoSeguro } from "@/lib/cientifico/arquivos";
import { db } from "@/lib/db";
import { formatarData } from "@/lib/datas";
import { idsPorPerfil, notificar } from "@/lib/notificacoes";
import { validarAnexos } from "@/lib/ocorrencias/regras";
import { LIMITES_TROCA, validarPedidoTroca, validarRespostaTroca } from "@/lib/trocas/regras";

/*
 * Trocas: só registro. Nenhuma ação aqui mexe na escala (plantões, escalas diárias, folgas):
 * a coordenação faz os ajustes à mão na Escala do mês.
 */

export type EstadoTroca = { erro?: string; ok?: string };

const LINK = "/escalas/trocas";

function revalidar() {
  revalidatePath(LINK);
  revalidatePath("/");
}

const texto = (dados: FormData, campo: string) => {
  const v = dados.get(campo);
  return typeof v === "string" ? v : "";
};

/** O residente pede uma troca: texto livre e até 3 anexos (PDF, PNG ou JPG). */
export async function pedirTroca(_: EstadoTroca, dados: FormData): Promise<EstadoTroca> {
  const residente = await exigirPermissao("troca.pedir");
  const lido = validarPedidoTroca(texto(dados, "texto"));
  if ("erro" in lido) return { erro: lido.erro };

  // Anexos: lidos, validados (inclusive o conteúdo) e guardados antes de gravar o pedido.
  const arquivos = dados.getAll("anexos").filter((a): a is File => a instanceof File && a.size > 0);
  if (arquivos.length > LIMITES_TROCA.anexos) return { erro: `Envie no máximo ${LIMITES_TROCA.anexos} anexos.` };
  const conteudos = await Promise.all(arquivos.map(async (a) => Buffer.from(await a.arrayBuffer())));
  const anexos = validarAnexos(
    arquivos.map((a, i) => ({ nome: a.name, tamanho: a.size, inicio: new Uint8Array(conteudos[i].subarray(0, 8)) })),
  );
  if ("erro" in anexos) return { erro: anexos.erro };

  const guardados: { chave: string; nome: string; tipo: string; tamanho: number }[] = [];
  try {
    for (const [i, a] of anexos.ok.entries()) {
      const chave = novaChave("trocas");
      await armazenamento().guardar(chave, conteudos[i], a.tipo);
      guardados.push({ chave, nome: nomeDeArquivoSeguro(a.nome), tipo: a.tipo, tamanho: conteudos[i].length });
    }
  } catch {
    await apagarObjetos(guardados.map((g) => g.chave)).catch(() => undefined);
    return { erro: "Não foi possível guardar os anexos. Tente de novo." };
  }

  try {
    await db.swapRequest.create({
      data: {
        residentId: residente.id,
        text: lido.ok,
        attachments: {
          create: guardados.map((g) => ({ storageKey: g.chave, fileName: g.nome, mimeType: g.tipo, sizeBytes: g.tamanho })),
        },
      },
      select: { id: true },
    });
  } catch {
    await apagarObjetos(guardados.map((g) => g.chave)).catch(() => undefined);
    return { erro: "Não foi possível enviar o pedido. Tente de novo." };
  }

  await notificar(await idsPorPerfil(["COORDINATOR"]), {
    tipo: "SWAP_REQUESTED",
    mensagem: `${residente.nome} fez um pedido de troca.`,
    link: LINK,
  });
  revalidar();
  return { ok: "Pedido enviado à coordenação." };
}

/** Quem pediu cancela o próprio pedido, enquanto não houver resposta. O pedido fica no histórico. */
export async function cancelarTroca(id: string): Promise<EstadoTroca> {
  const residente = await exigirPermissao("troca.pedir");
  const r = await db.swapRequest.updateMany({
    where: { id, residentId: residente.id, status: "PENDING" },
    data: { status: "CANCELLED", cancelledAt: new Date() },
  });
  if (r.count === 0) return { erro: "Só é possível cancelar um pedido seu que ainda não foi respondido." };
  revalidar();
  return { ok: "Pedido cancelado." };
}

/** A coordenação responde uma única vez (atendido ou negado, com texto). O pedido vai para o histórico. */
export async function responderTroca(id: string, _: EstadoTroca, dados: FormData): Promise<EstadoTroca> {
  const coordenador = await exigirPermissao("troca.responder");
  const lido = validarRespostaTroca({ resultado: texto(dados, "resultado"), resposta: texto(dados, "resposta") });
  if ("erro" in lido) return { erro: lido.erro };

  const r = await db.swapRequest.updateMany({
    where: { id, status: "PENDING" },
    data: { status: lido.ok.resultado, response: lido.ok.resposta, respondedById: coordenador.id, respondedAt: new Date() },
  });
  if (r.count === 0) return { erro: "Este pedido já foi respondido, cancelado ou excluído." };

  const pedido = await db.swapRequest.findUniqueOrThrow({ where: { id }, select: { residentId: true, createdAt: true } });
  await notificar([pedido.residentId], {
    tipo: "SWAP_ANSWERED",
    mensagem: `A coordenação respondeu o seu pedido de troca de ${formatarData(pedido.createdAt)}.`,
    link: LINK,
  });
  // Auditoria sem o texto: só o resultado.
  await registrarAuditoria({
    atorId: coordenador.id,
    acao: "troca.respondida",
    entidade: "swap_request",
    entidadeId: id,
    resumo: { resultado: lido.ok.resultado === "GRANTED" ? "atendido" : "negado" },
  });
  revalidar();
  return { ok: "Resposta enviada. O pedido foi para o histórico." };
}

/** A coordenação exclui um pedido em aberto (com os anexos). Pedido respondido ou cancelado fica arquivado. */
export async function excluirTroca(id: string): Promise<EstadoTroca> {
  const coordenador = await exigirPermissao("troca.responder");
  const pedido = await db.swapRequest.findUnique({
    where: { id },
    select: { status: true, residentId: true, createdAt: true, attachments: { select: { storageKey: true } } },
  });
  if (!pedido || pedido.status !== "PENDING") return { erro: "Só é possível excluir um pedido que ainda aguarda resposta." };

  // `status` no filtro: se alguém respondeu nesse meio-tempo, nada é apagado.
  const r = await db.swapRequest.deleteMany({ where: { id, status: "PENDING" } });
  if (r.count === 0) return { erro: "Este pedido acabou de ser respondido ou cancelado." };
  await apagarObjetos(pedido.attachments.map((a) => a.storageKey)).catch(() => undefined);

  await notificar([pedido.residentId], {
    tipo: "SWAP_DELETED",
    mensagem: `A coordenação excluiu o seu pedido de troca de ${formatarData(pedido.createdAt)}.`,
    link: LINK,
  });
  await registrarAuditoria({
    atorId: coordenador.id,
    acao: "troca.excluida",
    entidade: "swap_request",
    entidadeId: id,
    resumo: { anexos: pedido.attachments.length },
  });
  revalidar();
  return { ok: "Pedido excluído." };
}
