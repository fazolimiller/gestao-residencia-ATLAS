"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirPermissao } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/audit";
import { apagarObjetos, armazenamento } from "@/lib/armazenamento";
import { lerArquivo } from "@/lib/cientifico/conteudo";
import { db } from "@/lib/db";
import { paraDiaCalendario } from "@/lib/datas";
import { notificar } from "@/lib/notificacoes";
import { ehPerfil } from "@/lib/rbac/permissoes";
import {
  ESTADOS_ETAPA,
  ETAPAS,
  ROTULO_ESTADO,
  ROTULO_ETAPA,
  ROTULO_SITUACAO,
  TIPOS_ESTUDO,
  aplicarMudancaDeEtapa,
  etapaAtual,
  etapasIniciais,
  podeConduzirEtapas,
  podeEditarProjeto,
  podeGerenciarEquipe,
  resolverEquipe,
  validarEquipe,
  type PessoaDaEquipe,
} from "@/lib/cientifico/regras";
import { registrarEvento, usuarioEPapel } from "@/lib/cientifico/servidor";
import { hojeDia } from "@/lib/datas";

export type EstadoCientifico = { erro?: string; ok?: string };

const dataOpcional = z
  .string()
  .optional()
  .refine((d) => !d || paraDiaCalendario(d) !== null, "Informe uma data válida.");

function texto(v: FormDataEntryValue | null): string | undefined {
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
}

function dia(v: string | undefined): Date | null {
  return v ? new Date(`${v}T00:00:00Z`) : null;
}

function revalidarProjeto(id: string) {
  revalidatePath(`/cientifico/trabalhos/${id}`);
  revalidatePath("/cientifico/trabalhos");
  revalidatePath("/", "layout"); // pendências do sino
}

// ---------------------------------------------------------------------------
// Criar e editar o projeto
// ---------------------------------------------------------------------------

const camposDoProjeto = {
  titulo: z.string().trim().min(3, "O título precisa ter ao menos 3 caracteres.").max(200, "O título pode ter até 200 caracteres."),
  descricao: z.string().trim().max(4000, "A descrição pode ter até 4.000 caracteres.").optional(),
  tipo: z.enum(TIPOS_ESTUDO, { error: "Escolha o tipo de estudo." }),
  tipoOutro: z.string().trim().max(120, "A descrição do tipo pode ter até 120 caracteres.").optional(),
  inicio: z.string().refine((d) => paraDiaCalendario(d) !== null, "Informe a data de início."),
  prazo: dataOpcional,
};

function validarDatasETipo(v: { tipo: string; tipoOutro?: string; inicio: string; prazo?: string }, ctx: z.RefinementCtx) {
  if (v.tipo === "OTHER" && !v.tipoOutro) {
    ctx.addIssue({ code: "custom", path: ["tipoOutro"], message: "Descreva o tipo de estudo." });
  }
  if (v.prazo && v.prazo < v.inicio) {
    ctx.addIssue({ code: "custom", path: ["prazo"], message: "O prazo previsto não pode ser anterior ao início." });
  }
}

const esquemaNovoProjeto = z.object(camposDoProjeto).superRefine(validarDatasETipo);

async function pessoasAtivas(ids: string[]): Promise<Map<string, PessoaDaEquipe>> {
  const usuarios = await db.user.findMany({ where: { id: { in: ids }, active: true, role: { in: ["COORDINATOR", "PRECEPTOR", "RESIDENT"] } }, select: { id: true, role: true } });
  return new Map(usuarios.flatMap((u) => (ehPerfil(u.role) ? [[u.id, { id: u.id, perfil: u.role }] as const] : [])));
}

/** Cria um trabalho. Residente: é o responsável e autor. Preceptor: é o orientador e escolhe o residente. Coordenação: escolhe toda a equipe. */
export async function criarProjeto(_: EstadoCientifico, dados: FormData): Promise<EstadoCientifico> {
  const ator = await exigirPermissao("cientifico.criar");
  const lido = esquemaNovoProjeto.safeParse({
    titulo: dados.get("titulo"),
    descricao: texto(dados.get("descricao")),
    tipo: dados.get("tipo"),
    tipoOutro: texto(dados.get("tipoOutro")),
    inicio: dados.get("inicio"),
    prazo: texto(dados.get("prazo")),
  });
  if (!lido.success) return { erro: lido.error.issues[0].message };
  const v = lido.data;

  const responsavelId = texto(dados.get("responsavelId"));
  const orientadorId = texto(dados.get("orientadorId"));
  const colaboradorIds = dados.getAll("colaboradorIds").filter((x): x is string => typeof x === "string" && x !== "");

  const pessoas = await pessoasAtivas(
    [ator.id, responsavelId, orientadorId, ...colaboradorIds].filter((x): x is string => !!x),
  );
  const resolvido = resolverEquipe(
    { criador: { id: ator.id, perfil: ator.perfil }, responsavelId, orientadorId, colaboradorIds },
    pessoas,
  );
  if (!resolvido.ok) return { erro: resolvido.erro };
  const { leadId, advisorId, collaboratorIds } = resolvido.equipe;

  const criado = await db.project.create({
    data: {
      title: v.titulo,
      description: v.descricao ?? null,
      studyType: v.tipo,
      studyTypeOther: v.tipo === "OTHER" ? (v.tipoOutro ?? null) : null,
      startDate: dia(v.inicio)!,
      // Residente não define prazo: ele vira o responsável, e prazo é da coordenação ou do orientador.
      dueDate: ator.perfil === "RESIDENT" ? null : dia(v.prazo),
      createdById: ator.id,
      members: {
        create: [
          { userId: leadId, role: "LEAD" },
          ...(advisorId ? [{ userId: advisorId, role: "ADVISOR" as const }] : []),
          ...collaboratorIds.map((userId) => ({ userId, role: "COLLABORATOR" as const })),
        ],
      },
      steps: { create: etapasIniciais() },
      updates: { create: { kind: "EVENT", authorId: ator.id, message: "Trabalho criado." } },
    },
    select: { id: true },
  });

  await notificar(
    [leadId, advisorId, ...collaboratorIds].filter((id): id is string => !!id && id !== ator.id),
    { tipo: "PROJECT_ADDED", mensagem: `Você foi incluído no trabalho: ${v.titulo}`, link: `/cientifico/trabalhos/${criado.id}` },
  );
  await registrarAuditoria({
    atorId: ator.id,
    acao: "projeto.criado",
    entidade: "project",
    entidadeId: criado.id,
    resumo: { participantes: 1 + (advisorId ? 1 : 0) + collaboratorIds.length },
  });
  revalidarProjeto(criado.id);
  redirect(`/cientifico/trabalhos/${criado.id}`);
}

const esquemaEdicao = z
  .object({
    ...camposDoProjeto,
    situacao: z.enum(["ACTIVE", "SUSPENDED", "CANCELLED"], { error: "Escolha a situação." }),
  })
  .superRefine(validarDatasETipo);

/** Edita os dados do trabalho (título, descrição, tipo, datas e situação). */
export async function atualizarProjeto(projetoId: string, _: EstadoCientifico, dados: FormData): Promise<EstadoCientifico> {
  const { usuario, papel } = await usuarioEPapel(projetoId);
  if (!podeEditarProjeto(usuario.perfil, papel)) return { erro: "Você não participa deste trabalho." };

  const atual = await db.project.findUnique({ where: { id: projetoId }, select: { situation: true, dueDate: true } });
  if (!atual) return { erro: "Trabalho não encontrado." };

  // Prazo só muda pela coordenação ou pelo orientador; para os demais, vale o prazo atual.
  const prazo = podeConduzirEtapas(usuario.perfil, papel)
    ? texto(dados.get("prazo"))
    : (atual.dueDate?.toISOString().slice(0, 10) ?? undefined);
  const lido = esquemaEdicao.safeParse({
    titulo: dados.get("titulo"),
    descricao: texto(dados.get("descricao")),
    tipo: dados.get("tipo"),
    tipoOutro: texto(dados.get("tipoOutro")),
    inicio: dados.get("inicio"),
    prazo,
    situacao: dados.get("situacao"),
  });
  if (!lido.success) return { erro: lido.error.issues[0].message };
  const v = lido.data;

  await db.project.update({
    where: { id: projetoId },
    data: {
      title: v.titulo,
      description: v.descricao ?? null,
      studyType: v.tipo,
      studyTypeOther: v.tipo === "OTHER" ? (v.tipoOutro ?? null) : null,
      startDate: dia(v.inicio)!,
      dueDate: dia(v.prazo),
      situation: v.situacao,
    },
  });
  if (atual.situation !== v.situacao) {
    await registrarEvento(projetoId, `Situação alterada para ${ROTULO_SITUACAO[v.situacao]}.`, usuario.id);
  } else {
    await registrarEvento(projetoId, "Dados do trabalho atualizados.", usuario.id);
  }
  revalidarProjeto(projetoId);
  return { ok: "Dados salvos." };
}

/** Muda responsável, orientador e colaboradores. Só a coordenação. */
export async function salvarEquipe(projetoId: string, _: EstadoCientifico, dados: FormData): Promise<EstadoCientifico> {
  const { usuario } = await usuarioEPapel(projetoId);
  if (!podeGerenciarEquipe(usuario.perfil)) return { erro: "Só a coordenação muda a equipe do trabalho." };
  const leadId = texto(dados.get("responsavelId"));
  const advisorId = texto(dados.get("orientadorId"));
  const colaboradorIds = dados.getAll("colaboradorIds").filter((x): x is string => typeof x === "string" && x !== "");
  if (!leadId) return { erro: "Escolha o residente responsável." };

  const pessoas = await pessoasAtivas([leadId, advisorId, ...colaboradorIds].filter((x): x is string => !!x));
  const r = validarEquipe(leadId, advisorId, colaboradorIds, pessoas);
  if (!r.ok) return { erro: r.erro };
  const { equipe } = r;

  const antes = new Set((await db.projectMember.findMany({ where: { projectId: projetoId }, select: { userId: true } })).map((m) => m.userId));
  await db.$transaction([
    db.projectMember.deleteMany({ where: { projectId: projetoId } }),
    db.projectMember.createMany({
      data: [
        { projectId: projetoId, userId: equipe.leadId, role: "LEAD" },
        ...(equipe.advisorId ? [{ projectId: projetoId, userId: equipe.advisorId, role: "ADVISOR" as const }] : []),
        ...equipe.collaboratorIds.map((userId) => ({ projectId: projetoId, userId, role: "COLLABORATOR" as const })),
      ],
    }),
  ]);
  await registrarEvento(projetoId, "Equipe do trabalho atualizada.", usuario.id);

  const novos = [equipe.leadId, equipe.advisorId, ...equipe.collaboratorIds].filter((id): id is string => !!id && !antes.has(id) && id !== usuario.id);
  if (novos.length > 0) {
    const proj = await db.project.findUnique({ where: { id: projetoId }, select: { title: true } });
    await notificar(novos, {
      tipo: "PROJECT_ADDED",
      mensagem: `Você foi incluído no trabalho: ${proj?.title ?? ""}`,
      link: `/cientifico/trabalhos/${projetoId}`,
    });
  }
  revalidarProjeto(projetoId);
  return { ok: "Equipe atualizada." };
}

// ---------------------------------------------------------------------------
// Linha do tempo
// ---------------------------------------------------------------------------

/** Muda o estado de uma etapa (concluir, em andamento, não se aplica, pendente). */
export async function mudarEtapa(projetoId: string, etapa: string, estado: string): Promise<EstadoCientifico> {
  const e = z.enum(ETAPAS).safeParse(etapa);
  const s = z.enum(ESTADOS_ETAPA).safeParse(estado);
  if (!e.success || !s.success) return { erro: "Etapa ou estado inválido." };

  const { usuario, papel } = await usuarioEPapel(projetoId);
  if (!podeConduzirEtapas(usuario.perfil, papel)) return { erro: "Só a coordenação e o orientador mudam as etapas." };

  const passos = await db.projectStep.findMany({ where: { projectId: projetoId } });
  if (passos.length === 0) return { erro: "Trabalho não encontrado." };

  const novos = aplicarMudancaDeEtapa(
    passos.map((p) => ({ stage: p.stage, state: p.state, plannedDate: p.plannedDate, doneDate: p.doneDate })),
    e.data,
    s.data,
    hojeDia(),
  );
  await db.$transaction([
    ...novos.map((n) =>
      db.projectStep.update({
        where: { projectId_stage: { projectId: projetoId, stage: n.stage } },
        data: { state: n.state, doneDate: n.doneDate },
      }),
    ),
    db.project.update({ where: { id: projetoId }, data: { currentStage: etapaAtual(novos) } }),
  ]);
  await registrarEvento(projetoId, `Etapa "${ROTULO_ETAPA[e.data]}": ${ROTULO_ESTADO[s.data].toLowerCase()}.`, usuario.id);
  revalidarProjeto(projetoId);
  return { ok: "Etapa atualizada." };
}

/** Define (ou limpa) a data prevista de uma etapa. */
export async function definirDataDaEtapa(projetoId: string, etapa: string, data: string): Promise<EstadoCientifico> {
  const e = z.enum(ETAPAS).safeParse(etapa);
  if (!e.success) return { erro: "Etapa inválida." };
  if (data && paraDiaCalendario(data) === null) return { erro: "Informe uma data válida." };

  const { usuario, papel } = await usuarioEPapel(projetoId);
  if (!podeConduzirEtapas(usuario.perfil, papel)) return { erro: "Só a coordenação e o orientador definem prazos." };

  try {
    await db.projectStep.update({
      where: { projectId_stage: { projectId: projetoId, stage: e.data } },
      data: { plannedDate: dia(data || undefined) },
    });
  } catch {
    return { erro: "Etapa não encontrada." };
  }
  await registrarEvento(
    projetoId,
    data ? `Data prevista da etapa "${ROTULO_ETAPA[e.data]}" definida.` : `Data prevista da etapa "${ROTULO_ETAPA[e.data]}" removida.`,
    usuario.id,
  );
  revalidarProjeto(projetoId);
  return { ok: "Data salva." };
}

// ---------------------------------------------------------------------------
// Comitê de ética
// ---------------------------------------------------------------------------

const esquemaCep = z
  .object({
    protocolo: z.string().trim().max(40, "O número do protocolo pode ter até 40 caracteres.").optional(),
    submissao: dataOpcional,
    parecer: dataOpcional,
    resultado: z.enum(["SUBMITTED", "PENDING_ISSUES", "APPROVED", "REJECTED"]).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.submissao && v.parecer && v.parecer < v.submissao) {
      ctx.addIssue({ code: "custom", path: ["parecer"], message: "A data do parecer não pode ser anterior à submissão." });
    }
  });

export async function salvarCep(projetoId: string, _: EstadoCientifico, dados: FormData): Promise<EstadoCientifico> {
  const { usuario, papel } = await usuarioEPapel(projetoId);
  if (!podeEditarProjeto(usuario.perfil, papel)) return { erro: "Você não participa deste trabalho." };

  const lido = esquemaCep.safeParse({
    protocolo: texto(dados.get("protocolo")),
    submissao: texto(dados.get("submissao")),
    parecer: texto(dados.get("parecer")),
    resultado: texto(dados.get("resultado")),
  });
  if (!lido.success) return { erro: lido.error.issues[0].message };
  const v = lido.data;

  const valores = {
    protocolNumber: v.protocolo ?? null,
    submittedAt: dia(v.submissao),
    opinionAt: dia(v.parecer),
    result: v.resultado ?? null,
  };
  await db.ethicsReview.upsert({
    where: { projectId: projetoId },
    create: { projectId: projetoId, ...valores },
    update: valores,
  });
  await registrarEvento(projetoId, "Dados do comitê de ética (CEP) atualizados.", usuario.id);
  revalidarProjeto(projetoId);
  return { ok: "Dados do CEP salvos." };
}

// ---------------------------------------------------------------------------
// Produções (congresso e publicação)
// ---------------------------------------------------------------------------

const esquemaProducao = z.object({
  id: z.string().optional(),
  tipo: z.enum(["CONGRESS", "PUBLICATION"], { error: "Escolha o tipo da produção." }),
  titulo: z.string().trim().min(3, "O título precisa ter ao menos 3 caracteres.").max(200, "O título pode ter até 200 caracteres."),
  local: z.string().trim().min(2, "Informe o evento ou o periódico.").max(200, "O nome do evento ou periódico pode ter até 200 caracteres."),
  modalidade: z.string().trim().max(60, "A modalidade pode ter até 60 caracteres.").optional(),
  situacao: z.enum(["SUBMITTED", "ACCEPTED", "PRESENTED", "PUBLISHED", "REJECTED"], { error: "Escolha a situação." }),
  data: dataOpcional,
  link: z.string().trim().max(500, "O link pode ter até 500 caracteres.").optional(),
});

export async function salvarProducao(projetoId: string, _: EstadoCientifico, dados: FormData): Promise<EstadoCientifico> {
  const { usuario, papel } = await usuarioEPapel(projetoId);
  if (!podeEditarProjeto(usuario.perfil, papel)) return { erro: "Você não participa deste trabalho." };

  const lido = esquemaProducao.safeParse({
    id: texto(dados.get("id")),
    tipo: dados.get("tipo"),
    titulo: dados.get("titulo"),
    local: dados.get("local"),
    modalidade: texto(dados.get("modalidade")),
    situacao: dados.get("situacao"),
    data: texto(dados.get("data")),
    link: texto(dados.get("link")),
  });
  if (!lido.success) return { erro: lido.error.issues[0].message };
  const v = lido.data;
  if (v.link && !/^https?:\/\//i.test(v.link) && !/^10\.\d{4,9}\//.test(v.link)) {
    return { erro: "O link deve começar com https:// (ou ser um DOI, como 10.1234/abc)." };
  }
  // Ao registrar, já dá para anexar um arquivo (PDF do artigo, pôster, apresentação).
  const arquivo = v.id ? null : await lerArquivo(dados.get("arquivo"));
  if (arquivo && !arquivo.ok) return { erro: arquivo.erro };

  const campos = {
    kind: v.tipo,
    title: v.titulo,
    venue: v.local,
    modality: v.tipo === "CONGRESS" ? (v.modalidade ?? null) : null,
    status: v.situacao,
    date: dia(v.data),
    url: v.link ?? null,
  };
  if (v.id) {
    const existente = await db.projectProduction.findFirst({ where: { id: v.id, projectId: projetoId }, select: { id: true } });
    if (!existente) return { erro: "Produção não encontrada." };
    await db.projectProduction.update({ where: { id: v.id }, data: campos });
    await registrarEvento(projetoId, `Produção atualizada: ${v.titulo}.`, usuario.id);
  } else {
    const criada = await db.projectProduction.create({
      data: { ...campos, projectId: projetoId, createdById: usuario.id },
      select: { id: true },
    });
    await registrarEvento(projetoId, `Produção registrada: ${v.titulo}.`, usuario.id);
    if (arquivo) {
      await armazenamento().guardar(arquivo.chave, arquivo.dados, arquivo.tipo);
      await db.document.create({
        data: {
          title: arquivo.nomeArquivo.replace(/\.[^.]+$/, ""),
          projectId: projetoId,
          productionId: criada.id,
          ownerId: usuario.id,
          storage: "FILE",
          storageKey: arquivo.chave,
          fileName: arquivo.nomeArquivo,
          mimeType: arquivo.tipo,
          sizeBytes: arquivo.tamanho,
        },
      });
      await registrarEvento(projetoId, `Documento enviado: ${arquivo.nomeArquivo}.`, usuario.id);
    }
  }
  revalidarProjeto(projetoId);
  return { ok: v.id ? "Produção atualizada." : "Produção registrada." };
}

export async function excluirProducao(projetoId: string, producaoId: string): Promise<EstadoCientifico> {
  const { usuario, papel } = await usuarioEPapel(projetoId);
  if (!podeEditarProjeto(usuario.perfil, papel)) return { erro: "Você não participa deste trabalho." };

  const producao = await db.projectProduction.findFirst({
    where: { id: producaoId, projectId: projetoId },
    select: { title: true, documents: { select: { storageKey: true } } },
  });
  if (!producao) return { erro: "Produção não encontrada." };

  await db.projectProduction.delete({ where: { id: producaoId } });
  await apagarObjetos(producao.documents.map((d) => d.storageKey));
  await registrarEvento(projetoId, `Produção excluída: ${producao.title}.`, usuario.id);
  revalidarProjeto(projetoId);
  return { ok: "Produção excluída." };
}

// ---------------------------------------------------------------------------
// Histórico e exclusão
// ---------------------------------------------------------------------------

export async function comentar(projetoId: string, _: EstadoCientifico, dados: FormData): Promise<EstadoCientifico> {
  const { usuario, papel } = await usuarioEPapel(projetoId);
  if (!podeEditarProjeto(usuario.perfil, papel)) return { erro: "Só quem participa do trabalho comenta." };

  const lido = z
    .string()
    .trim()
    .min(1, "Escreva o comentário.")
    .max(2000, "O comentário pode ter até 2.000 caracteres.")
    .safeParse(dados.get("comentario"));
  if (!lido.success) return { erro: lido.error.issues[0].message };

  await db.projectUpdate.create({ data: { projectId: projetoId, kind: "COMMENT", authorId: usuario.id, message: lido.data } });
  revalidarProjeto(projetoId);
  return { ok: "Comentário publicado." };
}

/** Exclui o trabalho e todos os arquivos. Só a coordenação; definitivo. */
export async function excluirProjeto(projetoId: string): Promise<EstadoCientifico> {
  const ator = await exigirPermissao("cientifico.excluir_projeto");

  const projeto = await db.project.findUnique({
    where: { id: projetoId },
    select: { id: true, documents: { select: { storageKey: true } } },
  });
  if (!projeto) return { erro: "Trabalho não encontrado." };

  await db.project.delete({ where: { id: projetoId } });
  await apagarObjetos(projeto.documents.map((d) => d.storageKey));
  await registrarAuditoria({
    atorId: ator.id,
    acao: "projeto.excluido",
    entidade: "project",
    entidadeId: projetoId,
    resumo: { arquivos: projeto.documents.length },
  });
  revalidatePath("/cientifico/trabalhos");
  revalidatePath("/", "layout");
  redirect("/cientifico/trabalhos");
}
