"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth, loginGoogleAtivo } from "@/lib/auth/auth";
import { exigirPermissao } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/audit";
import { apagarObjetos } from "@/lib/armazenamento";
import { db } from "@/lib/db";
import { motivoParaNaoExcluir } from "@/lib/exclusao-usuario";
import { gerarSenhaTemporaria } from "@/lib/senha-temporaria";
import { hojeBrasil, hojeDia, isoParaBr, paraDiaCalendario } from "@/lib/datas";
import { validarPrazoLiberacao } from "@/lib/escala/liberacao";
import { notificar } from "@/lib/notificacoes";

export type EstadoUsuario = {
  erro?: string;
  ok?: string;
  /** Exibida uma única vez para a coordenação repassar à pessoa. */
  senhaTemporaria?: string;
};

const esquemaNovo = z
  .object({
    nome: z.string().trim().min(3, "Informe o nome completo.").max(120),
    email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
    perfil: z.enum(["COORDINATOR", "PRECEPTOR", "RESIDENT"], { error: "Escolha o perfil." }),
    ano: z.enum(["R1", "R2", "R3", "E"]).optional(),
    inicio: z.string().optional(),
    acesso: z.enum(["google", "senha"]).default("senha"),
    /** Matriz de escala que vira a conta da pessoa (só para R1). */
    matriz: z.string().max(100).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.perfil !== "RESIDENT") return;
    // Com matriz, o ano (R1) e o início (01/03 do ano de entrada) vêm da própria matriz.
    if (v.matriz) return;
    if (!v.ano) ctx.addIssue({ code: "custom", path: ["ano"], message: "Informe o ano do residente." });
    if (!v.inicio || Number.isNaN(Date.parse(v.inicio))) {
      ctx.addIssue({ code: "custom", path: ["inicio"], message: "Informe a data de início da residência." });
    }
  });

function vazioParaUndefined(v: FormDataEntryValue | null) {
  return typeof v === "string" && v !== "" ? v : undefined;
}

export async function criarUsuario(
  _: EstadoUsuario,
  dados: FormData,
): Promise<EstadoUsuario> {
  const ator = await exigirPermissao("usuarios.gerenciar");

  const lido = esquemaNovo.safeParse({
    nome: dados.get("nome"),
    email: dados.get("email"),
    perfil: dados.get("perfil"),
    ano: vazioParaUndefined(dados.get("ano")),
    inicio: vazioParaUndefined(dados.get("inicio")),
    acesso: vazioParaUndefined(dados.get("acesso")),
    matriz: vazioParaUndefined(dados.get("matriz")),
  });
  if (!lido.success) return { erro: lido.error.issues[0].message };
  const v = lido.data;
  const soGoogle = v.acesso === "google";
  if (soGoogle && !loginGoogleAtivo) return { erro: "O login com Google não está configurado neste servidor." };

  if (await db.user.findUnique({ where: { email: v.email }, select: { id: true } })) {
    return { erro: "Já existe uma conta com este e-mail." };
  }

  const matriz =
    v.perfil === "RESIDENT" && v.matriz
      ? await db.user.findUnique({ where: { id: v.matriz }, select: { id: true, name: true, role: true, residentProfile: { select: { year: true } } } })
      : null;
  if (v.perfil === "RESIDENT" && v.matriz && (!matriz || matriz.role !== "PLACEHOLDER" || !matriz.residentProfile)) {
    return { erro: "Essa matriz não está mais disponível. Recarregue a página e escolha outra." };
  }

  // "Só Google": sem senha no Atlas; a pessoa entra pelo Google e, no primeiro acesso, só aceita o termo.
  const senha = soGoogle ? null : gerarSenhaTemporaria();
  const hash = senha ? await (await auth.$context).password.hash(senha) : null;

  if (matriz) {
    // A matriz vira a conta da pessoa: mesmo id, então estágios, plantões, escala diária e folgas já
    // escalados nela passam a ser dela. O ano (R1) e o início (01/03 do ano de entrada) continuam os da matriz.
    const id = matriz.id;
    const virou = await db.$transaction(async (tx) => {
      const r = await tx.user.updateMany({
        where: { id, role: "PLACEHOLDER" },
        data: {
          name: v.nome,
          email: v.email,
          emailVerified: true,
          role: "RESIDENT",
          active: true,
          mustChangePassword: !soGoogle,
          createdAt: new Date(),
        },
      });
      if (r.count > 0 && hash) {
        await tx.account.create({ data: { id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: hash } });
      }
      return r.count;
    });
    if (virou === 0) return { erro: "Essa matriz não está mais disponível. Recarregue a página e escolha outra." };

    await registrarAuditoria({
      atorId: ator.id,
      acao: "usuario.criado",
      entidade: "user",
      entidadeId: id,
      resumo: { perfil: v.perfil, ano: matriz.residentProfile!.year, acesso: v.acesso, matriz: matriz.name },
    });
    revalidatePath("/admin/usuarios");
    revalidatePath("/escalas/rodizio");
    revalidatePath("/escalas/mes");
    const escala = `A escala da ${matriz.name} passou para a conta.`;
    if (!senha) return { ok: `Conta criada. ${escala} A pessoa entra com "Entrar com Google", usando a conta Google deste e-mail.` };
    return { ok: `Conta criada. ${escala} Anote a senha temporária: ela não será exibida de novo.`, senhaTemporaria: senha };
  }

  const id = randomUUID();

  await db.user.create({
    data: {
      id,
      name: v.nome,
      email: v.email,
      emailVerified: true,
      role: v.perfil,
      active: true,
      mustChangePassword: !soGoogle,
      ...(hash
        ? { accounts: { create: { id: randomUUID(), accountId: id, providerId: "credential", password: hash } } }
        : {}),
      ...(v.perfil === "RESIDENT" && v.ano && v.inicio
        ? { residentProfile: { create: { year: v.ano, startDate: new Date(v.inicio) } } }
        : {}),
      ...(v.perfil === "PRECEPTOR" ? { staffProfile: { create: {} } } : {}),
    },
  });

  await registrarAuditoria({
    atorId: ator.id,
    acao: "usuario.criado",
    entidade: "user",
    entidadeId: id,
    resumo: { perfil: v.perfil, ano: v.ano ?? null, acesso: v.acesso },
  });
  revalidatePath("/admin/usuarios");
  if (!senha) {
    return { ok: "Conta criada. A pessoa entra com \"Entrar com Google\", usando a conta Google deste e-mail." };
  }
  return { ok: "Conta criada. Anote a senha temporária: ela não será exibida de novo.", senhaTemporaria: senha };
}

export async function alternarAtivo(usuarioId: string): Promise<EstadoUsuario> {
  const ator = await exigirPermissao("usuarios.gerenciar");

  const alvo = await db.user.findUnique({
    where: { id: usuarioId },
    select: { id: true, active: true, role: true },
  });
  if (!alvo || alvo.role === "PLACEHOLDER") return { erro: "Usuário não encontrado." };

  if (alvo.active) {
    if (alvo.id === ator.id) return { erro: "Você não pode desativar a própria conta." };
    if (alvo.role === "COORDINATOR") {
      const outros = await db.user.count({
        where: { role: "COORDINATOR", active: true, id: { not: alvo.id } },
      });
      if (outros === 0) return { erro: "É preciso manter ao menos um coordenador ativo." };
    }
  }

  await db.$transaction([
    // Guarda quando a conta foi desativada (informativo; cadastros não expiram).
    db.user.update({ where: { id: alvo.id }, data: { active: !alvo.active, deactivatedAt: alvo.active ? new Date() : null } }),
    // Ao desativar, encerra as sessões abertas.
    ...(alvo.active ? [db.session.deleteMany({ where: { userId: alvo.id } })] : []),
  ]);
  await registrarAuditoria({
    atorId: ator.id,
    acao: alvo.active ? "usuario.desativado" : "usuario.reativado",
    entidade: "user",
    entidadeId: alvo.id,
  });
  revalidatePath("/admin/usuarios");
  return { ok: alvo.active ? "Conta desativada." : "Conta reativada." };
}

/**
 * Exclui a conta de forma permanente. Remove em cascata sessões, estágios, plantões,
 * escalas diárias, folgas e pedidos de troca da pessoa. Para preservar o histórico, prefira desativar.
 */
export async function excluirUsuario(usuarioId: string): Promise<EstadoUsuario> {
  const ator = await exigirPermissao("usuarios.gerenciar");

  if (usuarioId === ator.id) return { erro: "Você não pode excluir a própria conta." };

  const alvo = await db.user.findUnique({
    where: { id: usuarioId },
    select: {
      id: true,
      role: true,
      active: true,
      residentProfile: { select: { year: true } },
      _count: {
        select: {
          projectsCreated: true,
          productionsCreated: true,
          documentsOwned: true,
          occurrencesReported: true,
          occurrencesInvolving: true,
          occurrencesAnswered: true,
        },
      },
    },
  });
  if (!alvo || alvo.role === "PLACEHOLDER") return { erro: "Usuário não encontrado." };

  const c = alvo._count;
  const motivo = motivoParaNaoExcluir({
    trabalhos: c.projectsCreated,
    producoes: c.productionsCreated,
    documentos: c.documentsOwned,
    ocorrencias: c.occurrencesReported + c.occurrencesInvolving + c.occurrencesAnswered,
  });
  if (motivo) return { erro: motivo };

  if (alvo.role === "COORDINATOR" && alvo.active) {
    const outros = await db.user.count({
      where: { role: "COORDINATOR", active: true, id: { not: alvo.id } },
    });
    if (outros === 0) return { erro: "É preciso manter ao menos um coordenador ativo." };
  }

  // Pedidos de troca saem junto com a conta; os anexos são apagados do armazenamento depois.
  const anexosTrocas = await db.swapRequestAttachment.findMany({
    where: { request: { residentId: alvo.id } },
    select: { storageKey: true },
  });
  try {
    await db.user.delete({ where: { id: alvo.id } });
  } catch (e) {
    // Algum outro registro ainda aponta para a conta (chave estrangeira).
    if ((e as { code?: string }).code === "P2003") {
      return { erro: "Esta conta tem registros no histórico da residência e não pode ser excluída. Use Desativar." };
    }
    throw e;
  }
  await registrarAuditoria({
    atorId: ator.id,
    acao: "usuario.excluido",
    entidade: "user",
    entidadeId: alvo.id,
    resumo: { perfil: alvo.role, ano: alvo.residentProfile?.year ?? null },
  });
  await apagarObjetos(anexosTrocas.map((a) => a.storageKey)).catch(() => undefined);
  revalidatePath("/admin/usuarios");
  revalidatePath("/escalas", "layout");
  return { ok: "Conta excluída." };
}

export async function redefinirSenha(usuarioId: string): Promise<EstadoUsuario> {
  const ator = await exigirPermissao("usuarios.gerenciar");

  const alvo = await db.user.findUnique({
    where: { id: usuarioId },
    select: { id: true, role: true, accounts: { where: { providerId: "credential" }, select: { id: true } } },
  });
  if (!alvo || alvo.role === "PLACEHOLDER") return { erro: "Usuário não encontrado." };
  const conta = alvo.accounts[0];

  const senha = gerarSenhaTemporaria();
  const hash = await (await auth.$context).password.hash(senha);

  await db.$transaction([
    // Conta "Só Google" ganha aqui a sua primeira senha do Atlas.
    conta
      ? db.account.update({ where: { id: conta.id }, data: { password: hash } })
      : db.account.create({
          data: { id: randomUUID(), accountId: alvo.id, userId: alvo.id, providerId: "credential", password: hash },
        }),
    db.user.update({ where: { id: usuarioId }, data: { mustChangePassword: true } }),
    db.session.deleteMany({ where: { userId: usuarioId } }),
  ]);
  await registrarAuditoria({
    atorId: ator.id,
    acao: "usuario.senha_redefinida",
    entidade: "user",
    entidadeId: usuarioId,
  });
  revalidatePath("/admin/usuarios");
  return { ok: "Senha redefinida. Anote a senha temporária: ela não será exibida de novo.", senhaTemporaria: senha };
}

const esquemaSituacao = z.enum(["R1", "R2", "R3", "E", "EGRESSO"], { error: "Escolha o ano, Externo ou Egresso." });

/**
 * Ajuste manual do ano do residente (exceções à virada automática de 01/03: quem repete o ano,
 * licença que prorroga a residência) ou conclusão da residência (egresso, só consulta).
 */
export async function alterarAnoResidente(usuarioId: string, situacao: string): Promise<EstadoUsuario> {
  const ator = await exigirPermissao("usuarios.gerenciar");
  const lido = esquemaSituacao.safeParse(situacao);
  if (!lido.success) return { erro: lido.error.issues[0].message };
  const nova = lido.data;

  const alvo = await db.user.findUnique({
    where: { id: usuarioId },
    select: { id: true, role: true, residentProfile: { select: { year: true, endDate: true } } },
  });
  if (!alvo?.residentProfile || (alvo.role !== "RESIDENT" && alvo.role !== "GRADUATE")) {
    return { erro: "Só é possível alterar o ano de residentes e egressos." };
  }
  const atual = alvo.role === "GRADUATE" ? "EGRESSO" : alvo.residentProfile.year;
  if (atual === nova) return { ok: "Nada mudou." };

  await db.$transaction(
    nova === "EGRESSO"
      ? [
          db.user.update({ where: { id: alvo.id }, data: { role: "GRADUATE" } }),
          db.residentProfile.update({
            where: { userId: alvo.id },
            data: { endDate: alvo.residentProfile.endDate ?? hojeDia() },
          }),
        ]
      : [
          db.user.update({ where: { id: alvo.id }, data: { role: "RESIDENT" } }),
          db.residentProfile.update({ where: { userId: alvo.id }, data: { year: nova, endDate: null } }),
        ],
  );
  await registrarAuditoria({
    atorId: ator.id,
    acao: "usuario.ano_alterado",
    entidade: "user",
    entidadeId: alvo.id,
    resumo: { de: atual, para: nova },
  });
  revalidatePath("/admin/usuarios");
  revalidatePath("/escalas", "layout");
  return { ok: nova === "EGRESSO" ? "Residência concluída: a conta passou a egresso (só consulta)." : `Ano alterado para ${nova}.` };
}

/**
 * Libera (ou muda o prazo de) um residente ativo para editar a Escala do mês: escala diária,
 * plantões e folgas, que valem na hora. Sempre com prazo; vale até `ate` (aaaa-mm-dd), inclusive.
 */
export async function liberarEdicaoEscala(usuarioId: string, ate: string): Promise<EstadoUsuario> {
  const ator = await exigirPermissao("usuarios.gerenciar");
  const prazo = validarPrazoLiberacao(ate, hojeBrasil());
  if ("erro" in prazo) return { erro: prazo.erro };

  const r = await db.residentProfile.updateMany({
    where: { userId: usuarioId, user: { active: true, role: "RESIDENT" } },
    data: { scheduleEditorUntil: paraDiaCalendario(prazo.ok) },
  });
  if (r.count === 0) return { erro: "Só residentes ativos podem receber a liberação." };

  await notificar([usuarioId], {
    tipo: "SCHEDULE_EDIT_GRANTED",
    mensagem: `A coordenação liberou você para editar a Escala do mês (escala diária, plantões e folgas) até ${isoParaBr(prazo.ok)}.`,
    link: "/escalas/mes",
  });
  await registrarAuditoria({
    atorId: ator.id,
    acao: "escala.edicao_liberada",
    entidade: "user",
    entidadeId: usuarioId,
    resumo: { ate: prazo.ok },
  });
  revalidatePath("/admin/usuarios");
  revalidatePath("/escalas", "layout");
  return { ok: `Liberado para editar a escala até ${isoParaBr(prazo.ok)}.` };
}

/** Encerra a liberação antes do prazo. */
export async function encerrarEdicaoEscala(usuarioId: string): Promise<EstadoUsuario> {
  const ator = await exigirPermissao("usuarios.gerenciar");
  const r = await db.residentProfile.updateMany({
    where: { userId: usuarioId, scheduleEditorUntil: { not: null } },
    data: { scheduleEditorUntil: null },
  });
  if (r.count === 0) return { erro: "Este residente não tem liberação." };
  await registrarAuditoria({ atorId: ator.id, acao: "escala.edicao_encerrada", entidade: "user", entidadeId: usuarioId });
  revalidatePath("/admin/usuarios");
  revalidatePath("/escalas", "layout");
  return { ok: "Liberação encerrada." };
}
