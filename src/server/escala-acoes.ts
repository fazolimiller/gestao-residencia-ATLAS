"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPermissao } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/audit";
import { db } from "@/lib/db";
import { paraDiaCalendario } from "@/lib/datas";
import { nomeDoMes } from "@/lib/escala/descricao";
import { diasEntre, diaDaSemanaNumero, ehDiaUtil, somarDias } from "@/lib/escala/regras";
import {
  diaIso,
  gerarFolgasPlanejadas,
  limitesDoMes,
  paraDate,
} from "@/lib/escala/servico";

export type EstadoEscala = { erro?: string; ok?: string };

function revalidarEscalas() {
  revalidatePath("/escalas", "layout");
  revalidatePath("/");
}

const dia = z.string().refine((d) => paraDiaCalendario(d) !== null, "Informe uma data válida.");
const idTexto = z.string().min(1);

// ---------------------------------------------------------------------------
// Estágios e férias (rodízio)
// ---------------------------------------------------------------------------

const esquemaPeriodo = z
  .object({
    residente: idTexto.catch(""),
    tipo: z.enum(["STAGE", "VACATION"], { error: "Escolha estágio ou férias." }),
    servico: z.string().optional(),
    inicio: dia,
    fim: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    if (!v.residente) ctx.addIssue({ code: "custom", path: ["residente"], message: "Escolha o residente." });
    if (v.tipo === "STAGE" && !v.servico) {
      ctx.addIssue({ code: "custom", path: ["servico"], message: "Escolha o serviço do estágio." });
    }
    if (v.fim && paraDiaCalendario(v.fim) === null) {
      ctx.addIssue({ code: "custom", path: ["fim"], message: "Informe uma data final válida." });
    }
  });

export async function criarPeriodo(_: EstadoEscala, dados: FormData): Promise<EstadoEscala> {
  const ator = await exigirPermissao("escala.gerenciar");
  const lido = esquemaPeriodo.safeParse({
    residente: dados.get("residente"),
    tipo: dados.get("tipo"),
    servico: (dados.get("servico") as string) || undefined,
    inicio: dados.get("inicio"),
    fim: (dados.get("fim") as string) || undefined,
  });
  if (!lido.success) return { erro: lido.error.issues[0].message };
  const v = lido.data;

  // Estágios e férias duram 30 dias, salvo data final informada.
  const fim = v.fim ?? somarDias(v.inicio, 29);
  if (fim < v.inicio) return { erro: "A data final não pode ser anterior à inicial." };

  const residente = await db.residentProfile.findUnique({ where: { userId: v.residente }, select: { userId: true } });
  if (!residente) return { erro: "Residente não encontrado." };

  if (v.tipo === "STAGE") {
    const servico = await db.site.findFirst({
      where: { id: v.servico, active: true, uses: { has: "ROTATION" } },
      select: { id: true },
    });
    if (!servico) return { erro: "Serviço inválido para estágio." };
  }

  const criado = await db.rotation.create({
    data: {
      residentId: v.residente,
      type: v.tipo,
      siteId: v.tipo === "STAGE" ? v.servico : null,
      startDate: paraDate(v.inicio),
      endDate: paraDate(fim),
    },
  });
  await registrarAuditoria({
    atorId: ator.id,
    acao: "rodizio.criado",
    entidade: "rotation",
    entidadeId: criado.id,
    resumo: { tipo: v.tipo, inicio: v.inicio, fim },
  });
  revalidarEscalas();
  return { ok: "Período cadastrado." };
}

export async function excluirPeriodo(id: string): Promise<EstadoEscala> {
  const ator = await exigirPermissao("escala.gerenciar");
  idTexto.parse(id);
  try {
    await db.rotation.delete({ where: { id } });
  } catch {
    return { erro: "Período não encontrado." };
  }
  await registrarAuditoria({ atorId: ator.id, acao: "rodizio.excluido", entidade: "rotation", entidadeId: id });
  revalidarEscalas();
  return { ok: "Período excluído." };
}

// ---------------------------------------------------------------------------
// Plantões
// ---------------------------------------------------------------------------

const esquemaPlantoes = z.object({
  inicio: dia,
  fim: z.string().optional(),
  semana: z.array(z.coerce.number().int().min(0).max(6)).min(1, "Marque ao menos um dia da semana."),
  tipo: z.enum(["DAY", "NIGHT", "STANDBY"], { error: "Escolha o tipo de plantão." }),
  local: idTexto.catch(""),
  vagas: z.coerce.number({ error: "Informe as vagas." }).int().min(1, "Mínimo de 1 vaga.").max(20, "Máximo de 20 vagas."),
});

/** Cria um plantão (data única) ou vários (intervalo, nos dias da semana marcados). */
export async function criarPlantoes(_: EstadoEscala, dados: FormData): Promise<EstadoEscala> {
  const ator = await exigirPermissao("escala.gerenciar");
  const lido = esquemaPlantoes.safeParse({
    inicio: dados.get("inicio"),
    fim: (dados.get("fim") as string) || undefined,
    semana: dados.getAll("semana"),
    tipo: dados.get("tipo"),
    local: dados.get("local"),
    vagas: dados.get("vagas") || 1,
  });
  if (!lido.success) return { erro: lido.error.issues[0].message };
  const v = lido.data;
  if (!v.local) return { erro: "Escolha o local." };
  if (v.fim && paraDiaCalendario(v.fim) === null) return { erro: "Informe uma data final válida." };

  const fim = v.fim ?? v.inicio;
  if (fim < v.inicio) return { erro: "A data final não pode ser anterior à inicial." };
  const dias = diasEntre(v.inicio, fim).filter((d) => v.semana.includes(diaDaSemanaNumero(d)));
  if (dias.length === 0) return { erro: "Nenhuma data do período cai nos dias da semana marcados." };
  if (dias.length > 62) return { erro: "Crie no máximo 62 plantões por vez." };

  const local = await db.site.findFirst({
    where: { id: v.local, active: true, uses: { has: "SHIFT" } },
    select: { id: true },
  });
  if (!local) return { erro: "Local inválido para plantão." };

  // Evita duplicar o mesmo plantão (data, tipo e local) já existente.
  const existentes = await db.shift.findMany({
    where: { siteId: v.local, kind: v.tipo, date: { in: dias.map(paraDate) } },
    select: { date: true },
  });
  const jaExiste = new Set(existentes.map((e) => diaIso(e.date)));
  const novos = dias.filter((d) => !jaExiste.has(d));
  if (novos.length === 0) return { erro: "Esses plantões já existem." };

  await db.shift.createMany({
    data: novos.map((d) => ({ date: paraDate(d), kind: v.tipo, siteId: v.local, slots: v.vagas })),
  });
  await registrarAuditoria({
    atorId: ator.id,
    acao: "plantao.criado",
    entidade: "shift",
    resumo: { quantidade: novos.length, tipo: v.tipo, de: v.inicio, ate: fim },
  });
  revalidarEscalas();
  const ignorados = dias.length - novos.length;
  return {
    ok: `${novos.length} plantão(ões) criado(s) em rascunho${ignorados ? ` (${ignorados} já existia(m))` : ""}.`,
  };
}

export async function excluirPlantao(id: string): Promise<EstadoEscala> {
  const ator = await exigirPermissao("escala.gerenciar");
  idTexto.parse(id);
  const plantao = await db.shift.findUnique({ where: { id }, select: { status: true, date: true } });
  if (!plantao) return { erro: "Plantão não encontrado." };

  await db.shift.delete({ where: { id } });
  await registrarAuditoria({
    atorId: ator.id,
    acao: "plantao.excluido",
    entidade: "shift",
    entidadeId: id,
    resumo: { data: diaIso(plantao.date), publicado: plantao.status === "PUBLISHED" },
  });
  revalidarEscalas();
  return { ok: "Plantão excluído." };
}

export async function atribuirResidente(plantaoId: string, residenteId: string): Promise<EstadoEscala> {
  const ator = await exigirPermissao("escala.gerenciar");
  idTexto.parse(plantaoId);
  if (!residenteId) return { erro: "Escolha o residente." };

  const plantao = await db.shift.findUnique({
    where: { id: plantaoId },
    select: { id: true, slots: true, _count: { select: { assignments: true } } },
  });
  if (!plantao) return { erro: "Plantão não encontrado." };
  if (plantao._count.assignments >= plantao.slots) return { erro: "Este plantão já está com todas as vagas preenchidas." };

  const residente = await db.residentProfile.findUnique({
    where: { userId: residenteId },
    select: { userId: true, user: { select: { active: true } } },
  });
  if (!residente || !residente.user.active) return { erro: "Residente não encontrado ou desativado." };

  let atribuicaoId: string;
  try {
    const criada = await db.shiftAssignment.create({
      data: { shiftId: plantaoId, residentId: residenteId, createdById: ator.id },
    });
    atribuicaoId = criada.id;
  } catch {
    return { erro: "Este residente já está neste plantão." };
  }

  const folgas = await gerarFolgasPlanejadas(atribuicaoId);
  await registrarAuditoria({
    atorId: ator.id,
    acao: "plantao.atribuido",
    entidade: "shift_assignment",
    entidadeId: atribuicaoId,
    resumo: { plantao: plantaoId, folgas: folgas.criadas.length },
  });
  revalidarEscalas();
  const aviso = folgas.puladas.length
    ? ` Folga planejada em ${folgas.puladas.length} dia(s) de férias não foi criada.`
    : "";
  return { ok: `Residente atribuído.${aviso}` };
}

export async function removerAtribuicao(id: string): Promise<EstadoEscala> {
  const ator = await exigirPermissao("escala.gerenciar");
  idTexto.parse(id);
  try {
    // As folgas planejadas ligadas à atribuição saem junto (cascata).
    await db.shiftAssignment.delete({ where: { id } });
  } catch {
    return { erro: "Atribuição não encontrada." };
  }
  await registrarAuditoria({ atorId: ator.id, acao: "plantao.desatribuido", entidade: "shift_assignment", entidadeId: id });
  revalidarEscalas();
  return { ok: "Residente removido do plantão." };
}

// ---------------------------------------------------------------------------
// Escalas diárias
// ---------------------------------------------------------------------------

const esquemaDiaria = z.object({
  local: idTexto.catch(""),
  residente: idTexto.catch(""),
  inicio: dia,
  fim: z.string().optional(),
});

/** Escala um residente em um local nos dias úteis do período (feriados ficam de fora). */
export async function criarDiarias(_: EstadoEscala, dados: FormData): Promise<EstadoEscala> {
  const ator = await exigirPermissao("escala.gerenciar");
  const lido = esquemaDiaria.safeParse({
    local: dados.get("local"),
    residente: dados.get("residente"),
    inicio: dados.get("inicio"),
    fim: (dados.get("fim") as string) || undefined,
  });
  if (!lido.success) return { erro: lido.error.issues[0].message };
  const v = lido.data;
  if (!v.local) return { erro: "Escolha o local." };
  if (!v.residente) return { erro: "Escolha o residente." };
  if (v.fim && paraDiaCalendario(v.fim) === null) return { erro: "Informe uma data final válida." };

  const fim = v.fim ?? v.inicio;
  if (fim < v.inicio) return { erro: "A data final não pode ser anterior à inicial." };
  if (diasEntre(v.inicio, fim).length > 93) return { erro: "O período pode ter no máximo 93 dias." };

  const [local, residente, feriadosDb] = await Promise.all([
    db.site.findFirst({ where: { id: v.local, active: true, uses: { has: "DAILY" } }, select: { id: true } }),
    db.residentProfile.findUnique({ where: { userId: v.residente }, select: { userId: true } }),
    db.holiday.findMany({ where: { date: { gte: paraDate(v.inicio), lte: paraDate(fim) } }, select: { date: true } }),
  ]);
  if (!local) return { erro: "Local inválido para escala diária." };
  if (!residente) return { erro: "Residente não encontrado." };

  const feriados = new Set(feriadosDb.map((f) => diaIso(f.date)));
  const dias = diasEntre(v.inicio, fim).filter((d) => ehDiaUtil(d, feriados));
  if (dias.length === 0) return { erro: "O período não tem dias úteis." };

  const resultado = await db.dailyAssignment.createMany({
    data: dias.map((d) => ({ date: paraDate(d), siteId: v.local, residentId: v.residente })),
    skipDuplicates: true,
  });
  await registrarAuditoria({
    atorId: ator.id,
    acao: "diaria.criada",
    entidade: "daily_assignment",
    resumo: { quantidade: resultado.count, de: v.inicio, ate: fim },
  });
  revalidarEscalas();
  return { ok: `${resultado.count} dia(s) escalado(s) em rascunho.` };
}

/** Escala um residente em um local em um único dia (atribuição direta na célula da tabela). */
export async function escalarDiaria(
  localId: string,
  data: string,
  residenteId: string,
): Promise<EstadoEscala> {
  const ator = await exigirPermissao("escala.gerenciar");
  idTexto.parse(localId);
  if (!residenteId) return { erro: "Escolha o residente." };
  if (paraDiaCalendario(data) === null) return { erro: "Data inválida." };

  const [local, residente] = await Promise.all([
    db.site.findFirst({ where: { id: localId, active: true, uses: { has: "DAILY" } }, select: { id: true } }),
    db.residentProfile.findUnique({
      where: { userId: residenteId },
      select: { userId: true, user: { select: { active: true } } },
    }),
  ]);
  if (!local) return { erro: "Local inválido para escala diária." };
  if (!residente || !residente.user.active) return { erro: "Residente não encontrado ou desativado." };

  const criada = await db.dailyAssignment.createMany({
    data: [{ date: paraDate(data), siteId: localId, residentId: residenteId }],
    skipDuplicates: true,
  });
  if (criada.count === 0) return { erro: "Este residente já está escalado neste local e dia." };

  await registrarAuditoria({
    atorId: ator.id,
    acao: "diaria.criada",
    entidade: "daily_assignment",
    resumo: { quantidade: 1, de: data, ate: data },
  });
  revalidarEscalas();
  return { ok: "Residente escalado." };
}

export async function removerDiaria(id: string): Promise<EstadoEscala> {
  const ator = await exigirPermissao("escala.gerenciar");
  idTexto.parse(id);
  try {
    await db.dailyAssignment.delete({ where: { id } });
  } catch {
    return { erro: "Escala não encontrada." };
  }
  await registrarAuditoria({ atorId: ator.id, acao: "diaria.removida", entidade: "daily_assignment", entidadeId: id });
  revalidarEscalas();
  return { ok: "Removido da escala diária." };
}

// ---------------------------------------------------------------------------
// Publicação
// ---------------------------------------------------------------------------

/** Publica todos os plantões e escalas diárias em rascunho do mês e registra no histórico. */
export async function publicarMes(mes: string): Promise<EstadoEscala> {
  const ator = await exigirPermissao("escala.gerenciar");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return { erro: "Mês inválido." };
  const { inicio, fim } = limitesDoMes(mes);
  const intervalo = { gte: paraDate(inicio), lte: paraDate(fim) };
  const agora = new Date();

  const [plantoes, diarias] = await db.$transaction([
    db.shift.updateMany({
      where: { date: intervalo, status: "DRAFT" },
      data: { status: "PUBLISHED", publishedAt: agora },
    }),
    db.dailyAssignment.updateMany({ where: { date: intervalo, status: "DRAFT" }, data: { status: "PUBLISHED" } }),
  ]);
  if (plantoes.count === 0 && diarias.count === 0) return { erro: "Não há itens em rascunho neste mês." };

  await db.schedulePublication.create({
    data: { month: mes, publishedById: ator.id, publishedAt: agora, shifts: plantoes.count, dailyAssignments: diarias.count },
  });
  await registrarAuditoria({
    atorId: ator.id,
    acao: "escala.publicada",
    entidade: "schedule",
    resumo: { mes, plantoes: plantoes.count, diarias: diarias.count },
  });
  revalidarEscalas();
  return {
    ok: `Escala de ${nomeDoMes(mes)} publicada: ${plantoes.count} plantão(ões) e ${diarias.count} dia(s) de escala diária.`,
  };
}

// ---------------------------------------------------------------------------
// Regras de folga planejada
// ---------------------------------------------------------------------------

const esquemaRegra = z.object({
  ano: z.enum(["ME1", "ME2", "ME3"]),
  tipoDia: z.enum(["SATURDAY", "SUNDAY", "HOLIDAY", "NIGHT_SHIFT"]),
  dias: z.coerce.number({ error: "Informe os dias." }).int().min(0, "Use de 0 a 7 dias.").max(7, "Use de 0 a 7 dias."),
  ativa: z.boolean(),
});

export async function salvarRegraFolga(valores: z.input<typeof esquemaRegra>): Promise<EstadoEscala> {
  const ator = await exigirPermissao("configuracoes.gerenciar");
  const lido = esquemaRegra.safeParse(valores);
  if (!lido.success) return { erro: lido.error.issues[0].message };
  const v = lido.data;

  await db.leaveRule.upsert({
    where: { year_dayType: { year: v.ano, dayType: v.tipoDia } },
    create: { year: v.ano, dayType: v.tipoDia, offsetDays: v.dias, active: v.ativa && v.dias > 0, isExample: false },
    update: { offsetDays: v.dias, active: v.ativa && v.dias > 0, isExample: false },
  });
  await registrarAuditoria({
    atorId: ator.id,
    acao: "regra_folga.editada",
    entidade: "leave_rule",
    resumo: { ano: v.ano, tipoDia: v.tipoDia, dias: v.dias, ativa: v.ativa },
  });
  revalidarEscalas();
  return { ok: "Regra salva. Use \"Recalcular folgas\" para aplicar aos plantões já atribuídos." };
}

/** Recalcula as folgas planejadas de todos os plantões atribuídos de hoje em diante. */
export async function recalcularFolgas(): Promise<EstadoEscala> {
  const ator = await exigirPermissao("configuracoes.gerenciar");
  const hoje = paraDate(new Date().toISOString().slice(0, 10));
  const atribuicoes = await db.shiftAssignment.findMany({
    where: { shift: { date: { gte: hoje } } },
    select: { id: true },
  });
  for (const a of atribuicoes) await gerarFolgasPlanejadas(a.id);

  await registrarAuditoria({
    atorId: ator.id,
    acao: "folgas.recalculadas",
    entidade: "leave_request",
    resumo: { atribuicoes: atribuicoes.length },
  });
  revalidarEscalas();
  return { ok: `Folgas recalculadas para ${atribuicoes.length} atribuição(ões) a partir de hoje.` };
}
