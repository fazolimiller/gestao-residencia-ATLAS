"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPermissao, exigirUsuario } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/audit";
import { db } from "@/lib/db";
import { hojeBrasil, paraDiaCalendario } from "@/lib/datas";
import { CATEGORIAS_AVISO } from "@/lib/avisos";
import { destinatariosDoAviso, filtroDeAvisosVisiveis } from "@/lib/avisos-servidor";
import { notificar } from "@/lib/notificacoes";
import { ehTipoAvisoAutomatico, validarAvisoAutomatico } from "@/lib/avisos-automaticos";

export type EstadoAviso = { erro?: string; ok?: string };

const dataOpcional = z
  .string()
  .optional()
  .refine((d) => !d || paraDiaCalendario(d) !== null, "Informe uma data válida.");

const esquemaAviso = z
  .object({
    id: z.string().optional(),
    titulo: z.string().trim().min(3, "O título precisa ter ao menos 3 caracteres.").max(120, "O título pode ter até 120 caracteres."),
    texto: z.string().trim().min(1, "Escreva o texto do aviso.").max(5000, "O texto pode ter até 5.000 caracteres."),
    categoria: z.enum(CATEGORIAS_AVISO, { error: "Escolha a categoria." }),
    dataEvento: dataOpcional,
    publico: z.enum(["ALL", "YEAR", "ROLE"], { error: "Escolha o público." }),
    ano: z.enum(["R1", "R2", "R3", "E"]).optional(),
    perfil: z.enum(["COORDINATOR", "PRECEPTOR", "RESIDENT"]).optional(),
    fixado: z.boolean(),
    expiraEm: dataOpcional,
  })
  .superRefine((v, ctx) => {
    if (v.publico === "YEAR" && !v.ano) ctx.addIssue({ code: "custom", path: ["ano"], message: "Escolha o ano de residência." });
    if (v.publico === "ROLE" && !v.perfil) ctx.addIssue({ code: "custom", path: ["perfil"], message: "Escolha o perfil." });
    if (v.expiraEm && v.expiraEm < hojeBrasil()) {
      ctx.addIssue({ code: "custom", path: ["expiraEm"], message: "A data de expiração não pode estar no passado." });
    }
  });

function vazio(v: FormDataEntryValue | null): string | undefined {
  return typeof v === "string" && v !== "" ? v : undefined;
}

function revalidarAvisos() {
  revalidatePath("/");
}

/** Cria (sem `id`) ou edita (com `id`) um aviso. Só a coordenação. Aviso novo notifica o público. */
export async function salvarAviso(_: EstadoAviso, dados: FormData): Promise<EstadoAviso> {
  const ator = await exigirPermissao("aviso.publicar");
  const lido = esquemaAviso.safeParse({
    id: vazio(dados.get("id")),
    titulo: dados.get("titulo"),
    texto: dados.get("texto"),
    categoria: dados.get("categoria"),
    dataEvento: vazio(dados.get("dataEvento")),
    publico: dados.get("publico"),
    ano: vazio(dados.get("ano")),
    perfil: vazio(dados.get("perfil")),
    fixado: dados.get("fixado") === "on",
    expiraEm: vazio(dados.get("expiraEm")),
  });
  if (!lido.success) return { erro: lido.error.issues[0].message };
  const v = lido.data;

  const campos = {
    title: v.titulo,
    body: v.texto,
    category: v.categoria,
    eventDate: v.dataEvento ? new Date(`${v.dataEvento}T00:00:00Z`) : null,
    audience: v.publico,
    targetYear: v.publico === "YEAR" ? (v.ano ?? null) : null,
    targetRole: v.publico === "ROLE" ? (v.perfil ?? null) : null,
    pinned: v.fixado,
    expiresAt: v.expiraEm ? new Date(`${v.expiraEm}T00:00:00Z`) : null,
  } as const;

  if (v.id) {
    try {
      await db.announcement.update({ where: { id: v.id }, data: campos });
    } catch {
      return { erro: "Aviso não encontrado." };
    }
    await registrarAuditoria({ atorId: ator.id, acao: "aviso.editado", entidade: "announcement", entidadeId: v.id });
    revalidarAvisos();
    return { ok: "Aviso atualizado." };
  }

  const criado = await db.announcement.create({ data: { ...campos, authorId: ator.id }, select: { id: true } });
  const destinatarios = await destinatariosDoAviso(
    { audience: campos.audience, targetYear: campos.targetYear, targetRole: campos.targetRole },
    ator.id,
  );
  await notificar(
    destinatarios.map((d) => d.id),
    { tipo: "ANNOUNCEMENT", mensagem: `Novo aviso: ${v.titulo}`, link: "/#avisos" },
  );
  await registrarAuditoria({
    atorId: ator.id,
    acao: "aviso.publicado",
    entidade: "announcement",
    entidadeId: criado.id,
    resumo: { publico: v.publico, categoria: v.categoria, destinatarios: destinatarios.length },
  });
  revalidarAvisos();
  return { ok: `Aviso publicado para ${destinatarios.length} pessoa(s).` };
}

export async function alternarFixado(id: string): Promise<EstadoAviso> {
  const ator = await exigirPermissao("aviso.publicar");
  const aviso = await db.announcement.findUnique({ where: { id }, select: { pinned: true } });
  if (!aviso) return { erro: "Aviso não encontrado." };
  await db.announcement.update({ where: { id }, data: { pinned: !aviso.pinned } });
  await registrarAuditoria({
    atorId: ator.id,
    acao: aviso.pinned ? "aviso.desafixado" : "aviso.fixado",
    entidade: "announcement",
    entidadeId: id,
  });
  revalidarAvisos();
  return { ok: aviso.pinned ? "Aviso desafixado." : "Aviso fixado." };
}

export async function excluirAviso(id: string): Promise<EstadoAviso> {
  const ator = await exigirPermissao("aviso.publicar");
  try {
    await db.announcement.delete({ where: { id } });
  } catch {
    return { erro: "Aviso não encontrado." };
  }
  await registrarAuditoria({ atorId: ator.id, acao: "aviso.excluido", entidade: "announcement", entidadeId: id });
  revalidarAvisos();
  return { ok: "Aviso excluído." };
}

/** Confirma a leitura do aviso pelo usuário logado (só avisos destinados a ele). */
export async function marcarAvisoLido(id: string): Promise<void> {
  const usuario = await exigirUsuario();

  const visivel = await db.announcement.findFirst({
    where: { id, ...(await filtroDeAvisosVisiveis(usuario)) },
    select: { id: true },
  });
  if (!visivel) return;

  await db.announcementRead.upsert({
    where: { announcementId_userId: { announcementId: id, userId: usuario.id } },
    create: { announcementId: id, userId: usuario.id },
    update: {},
  });
  revalidatePath("/");
}

/**
 * Edita o título, o texto e o botão de um aviso automático (Avaliação ou Feedback). Só a coordenação.
 * O público, o prazo e o link continuam automáticos; o aviso não pode ser excluído.
 */
export async function salvarAvisoAutomatico(tipo: string, _: EstadoAviso, dados: FormData): Promise<EstadoAviso> {
  const ator = await exigirPermissao("aviso.publicar");
  if (!ehTipoAvisoAutomatico(tipo)) return { erro: "Aviso automático não encontrado." };
  const campo = (nome: string) => {
    const v = dados.get(nome);
    return typeof v === "string" ? v : "";
  };
  const lido = validarAvisoAutomatico({ titulo: campo("titulo"), texto: campo("texto"), botao: campo("botao") });
  if ("erro" in lido) return { erro: lido.erro };

  const textos = { title: lido.ok.titulo, body: lido.ok.texto, buttonLabel: lido.ok.botao, updatedById: ator.id };
  await db.automaticAnnouncement.upsert({ where: { kind: tipo }, create: { kind: tipo, ...textos }, update: textos });
  await registrarAuditoria({
    atorId: ator.id,
    acao: "aviso.automatico_editado",
    entidade: "automatic_announcement",
    entidadeId: tipo,
  });
  revalidarAvisos();
  return { ok: "Aviso atualizado." };
}
