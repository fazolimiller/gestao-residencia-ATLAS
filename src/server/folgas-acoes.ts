"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPermissao } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/audit";
import { db } from "@/lib/db";
import { paraDiaCalendario } from "@/lib/datas";
import { dataCurta } from "@/lib/escala/descricao";
import { diasEntre } from "@/lib/escala/regras";
import { diaIso, paraDate } from "@/lib/escala/servico";
import { idsPorPerfil, notificar } from "@/lib/notificacoes";
import { MAX_DIAS_PEDIDO, TIPO_TROCA, TIPOS_PEDIDO } from "@/lib/folgas";

export type EstadoFolga = { erro?: string; ok?: string };


function revalidarFolgas() {
  revalidatePath("/escalas", "layout");
  revalidatePath("/");
}

function hojeBrasil(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

const dia = z.string().refine((d) => paraDiaCalendario(d) !== null, "Informe uma data válida.");

const esquemaPedido = z.object({
  modo: z.enum(["FOLGA", "TROCA"]),
  tipo: z.enum(TIPOS_PEDIDO).optional(),
  inicio: dia,
  fim: z.string().optional(),
  justificativa: z.string().trim().max(500, "A justificativa pode ter até 500 caracteres.").optional(),
  troca: z.string().optional(),
});

/** O residente pede folga (período, tipo e justificativa) ou a troca de uma folga planejada. */
export async function pedirFolga(_: EstadoFolga, dados: FormData): Promise<EstadoFolga> {
  const usuario = await exigirPermissao("folga.pedir");
  const lido = esquemaPedido.safeParse({
    modo: dados.get("modo") || "FOLGA",
    tipo: (dados.get("tipo") as string) || undefined,
    inicio: dados.get("inicio"),
    fim: (dados.get("fim") as string) || undefined,
    justificativa: (dados.get("justificativa") as string) || undefined,
    troca: (dados.get("troca") as string) || undefined,
  });
  if (!lido.success) return { erro: lido.error.issues[0].message };
  const v = lido.data;

  const fim = v.fim || v.inicio;
  if (fim < v.inicio) return { erro: "A data final não pode ser anterior à inicial." };
  if (v.inicio < hojeBrasil()) return { erro: "O pedido precisa começar hoje ou em uma data futura." };
  if (diasEntre(v.inicio, fim).length > MAX_DIAS_PEDIDO) {
    return { erro: `O pedido pode ter no máximo ${MAX_DIAS_PEDIDO} dias.` };
  }
  if (v.modo === "FOLGA" && !v.tipo) return { erro: "Escolha o tipo do pedido." };

  const perfil = await db.residentProfile.findUnique({
    where: { userId: usuario.id },
    select: { userId: true },
  });
  if (!perfil) return { erro: "Somente residentes pedem folga." };

  let substitui: string | undefined;
  if (v.modo === "TROCA") {
    if (!v.troca) return { erro: "Escolha a folga planejada que você quer trocar." };
    const planejada = await db.leaveRequest.findFirst({
      where: {
        id: v.troca,
        residentId: usuario.id,
        origin: "PLANNED",
        status: "APPROVED",
        startDate: { gte: paraDate(hojeBrasil()) },
      },
      select: { id: true },
    });
    if (!planejada) return { erro: "Folga planejada não encontrada ou já passou." };
    const jaPedida = await db.leaveRequest.count({
      where: { replacesId: planejada.id, status: "PENDING" },
    });
    if (jaPedida > 0) return { erro: "Já existe um pedido de troca pendente para esta folga." };
    substitui = planejada.id;
  }

  const sobreposto = await db.leaveRequest.count({
    where: {
      residentId: usuario.id,
      origin: "REQUESTED",
      status: { in: ["PENDING", "APPROVED"] },
      startDate: { lte: paraDate(fim) },
      endDate: { gte: paraDate(v.inicio) },
    },
  });
  if (sobreposto > 0) return { erro: "Você já tem um pedido pendente ou aprovado que se sobrepõe a este período." };

  const criado = await db.leaveRequest.create({
    data: {
      residentId: usuario.id,
      startDate: paraDate(v.inicio),
      endDate: paraDate(fim),
      origin: "REQUESTED",
      status: "PENDING",
      leaveType: v.modo === "TROCA" ? TIPO_TROCA : v.tipo,
      justification: v.justificativa || null,
      replacesId: substitui,
    },
    select: { id: true },
  });

  const coordenadores = await idsPorPerfil(["COORDINATOR"]);
  await notificar(coordenadores, {
    tipo: "LEAVE_REQUESTED",
    mensagem: `${usuario.nome} pediu ${v.modo === "TROCA" ? "troca de folga" : "folga"} de ${dataCurta(v.inicio)}${fim !== v.inicio ? ` a ${dataCurta(fim)}` : ""}.`,
    link: "/escalas/folgas",
  });
  await registrarAuditoria({
    atorId: usuario.id,
    acao: "folga.pedida",
    entidade: "leave_request",
    entidadeId: criado.id,
    resumo: { tipo: v.modo === "TROCA" ? TIPO_TROCA : (v.tipo ?? null), inicio: v.inicio, fim },
  });
  revalidarFolgas();
  return { ok: "Pedido enviado. A coordenação foi avisada e você será notificado da decisão." };
}

/** O residente cancela o próprio pedido enquanto ele está pendente. */
export async function cancelarPedido(id: string): Promise<EstadoFolga> {
  const usuario = await exigirPermissao("folga.pedir");
  z.string().min(1).parse(id);

  const pedido = await db.leaveRequest.findFirst({
    where: { id, residentId: usuario.id, origin: "REQUESTED" },
    select: { status: true },
  });
  if (!pedido) return { erro: "Pedido não encontrado." };
  if (pedido.status !== "PENDING") return { erro: "Só é possível cancelar pedidos pendentes." };

  await db.leaveRequest.update({ where: { id }, data: { status: "CANCELLED" } });
  await registrarAuditoria({ atorId: usuario.id, acao: "folga.cancelada", entidade: "leave_request", entidadeId: id });
  revalidarFolgas();
  return { ok: "Pedido cancelado." };
}

const esquemaDecisao = z.object({
  id: z.string().min(1),
  decisao: z.enum(["APPROVED", "REJECTED"]),
  observacao: z.string().trim().max(500, "A observação pode ter até 500 caracteres.").optional(),
});

/** A coordenação aprova ou recusa um pedido pendente. Recusar exige uma observação. */
export async function decidirPedido(valores: z.input<typeof esquemaDecisao>): Promise<EstadoFolga> {
  const ator = await exigirPermissao("folga.decidir");
  const lido = esquemaDecisao.safeParse(valores);
  if (!lido.success) return { erro: lido.error.issues[0].message };
  const v = lido.data;

  if (v.decisao === "REJECTED" && (!v.observacao || v.observacao.length < 3)) {
    return { erro: "Ao recusar, explique o motivo na observação." };
  }

  const pedido = await db.leaveRequest.findUnique({
    where: { id: v.id },
    select: { id: true, residentId: true, status: true, origin: true, startDate: true, endDate: true, replacesId: true },
  });
  if (!pedido || pedido.origin !== "REQUESTED") return { erro: "Pedido não encontrado." };
  if (pedido.status !== "PENDING") return { erro: "Este pedido já foi decidido ou cancelado." };

  await db.$transaction([
    db.leaveRequest.update({
      where: { id: pedido.id },
      data: {
        status: v.decisao,
        decidedById: ator.id,
        decidedAt: new Date(),
        decisionNote: v.observacao || null,
      },
    }),
    // Troca aprovada: a folga planejada antiga deixa de valer.
    ...(v.decisao === "APPROVED" && pedido.replacesId
      ? [
          db.leaveRequest.updateMany({
            where: { id: pedido.replacesId, status: "APPROVED", origin: "PLANNED" },
            data: { status: "CANCELLED" },
          }),
        ]
      : []),
  ]);

  const ini = diaIso(pedido.startDate);
  const fim = diaIso(pedido.endDate);
  const periodo = `${dataCurta(ini)}${fim !== ini ? ` a ${dataCurta(fim)}` : ""}`;
  await notificar([pedido.residentId], {
    tipo: "LEAVE_DECIDED",
    mensagem: `Seu pedido de ${periodo} foi ${v.decisao === "APPROVED" ? "aprovado" : "recusado"}.${v.observacao ? ` Observação: ${v.observacao}` : ""}`,
    link: "/escalas/folgas",
  });
  await registrarAuditoria({
    atorId: ator.id,
    acao: v.decisao === "APPROVED" ? "folga.aprovada" : "folga.recusada",
    entidade: "leave_request",
    entidadeId: pedido.id,
  });
  revalidarFolgas();
  return { ok: v.decisao === "APPROVED" ? "Pedido aprovado." : "Pedido recusado." };
}
