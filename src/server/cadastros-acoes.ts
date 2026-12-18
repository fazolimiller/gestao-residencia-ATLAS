"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPermissao } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/audit";
import { db } from "@/lib/db";
import { isoParaBr, paraDiaCalendario } from "@/lib/datas";
import { avisoEscalaDiariaNoFeriado, diasDoPeriodo, feriadosNacionais } from "@/lib/escala/feriados";
import { CHAVES_COR } from "@/lib/escala/cores";

export type EstadoCadastro = { erro?: string; ok?: string };

const CAMINHO = "/escalas/cadastros";
/** Trava contra erro de digitação no período de um feriado (não é regra da residência). */
const MAX_DIAS_FERIADO = 31;

/** Aviso de escala diária já lançada nos novos feriados (ela não vale em feriado). */
async function avisoEscalaDiaria(datas: Date[]): Promise<string | null> {
  if (datas.length === 0) return null;
  const escaladas = await db.dailyAssignment.findMany({ where: { date: { in: datas } }, select: { date: true } });
  return avisoEscalaDiariaNoFeriado(
    escaladas.length,
    escaladas.map((e) => e.date.toISOString().slice(0, 10)),
  );
}

const esquemaServico = z.object({
  nome: z.string().trim().min(2, "Informe o nome do serviço.").max(80),
  tipo: z.enum(["INTERNAL", "EXTERNAL"], { error: "Escolha interno ou externo." }),
  usos: z
    .array(z.enum(["ROTATION", "DAILY", "SHIFT"]))
    .min(1, "Marque ao menos um uso (estágio, escala diária ou plantão)."),
  cobertura: z.coerce
    .number({ error: "Informe um número de residentes." })
    .int("A cobertura deve ser um número inteiro.")
    .min(0, "A cobertura não pode ser negativa.")
    .max(20, "A cobertura máxima é 20 residentes."),
  // Vazio = cor padrão do tipo.
  cor: z.enum(CHAVES_COR as [string, ...string[]], { error: "Cor inválida." }).nullable(),
  rotina: z.boolean(),
});

function lerServico(dados: FormData) {
  return esquemaServico.safeParse({
    nome: dados.get("nome"),
    tipo: dados.get("tipo"),
    usos: dados.getAll("usos"),
    cobertura: dados.get("cobertura") || 0,
    cor: (dados.get("cor") as string | null) || null,
    rotina: dados.get("rotina") === "1",
  });
}

export async function criarServico(_: EstadoCadastro, dados: FormData): Promise<EstadoCadastro> {
  const ator = await exigirPermissao("cadastros.gerenciar");
  const lido = lerServico(dados);
  if (!lido.success) return { erro: lido.error.issues[0].message };
  const v = lido.data;

  if (await db.site.findUnique({ where: { name: v.nome }, select: { id: true } })) {
    return { erro: "Já existe um serviço com este nome." };
  }
  const criado = await db.site.create({
    data: { name: v.nome, kind: v.tipo, uses: v.usos, dailyCoverage: v.cobertura, color: v.cor, inRoutine: v.rotina },
  });
  await registrarAuditoria({
    atorId: ator.id,
    acao: "servico.criado",
    entidade: "site",
    entidadeId: criado.id,
    resumo: { tipo: v.tipo, usos: v.usos, cobertura: v.cobertura, ...(v.cor ? { cor: v.cor } : {}), ...(v.rotina ? { rotina: true } : {}) },
  });
  revalidatePath(CAMINHO);
  return { ok: "Serviço cadastrado." };
}

export async function atualizarServico(
  id: string,
  _: EstadoCadastro,
  dados: FormData,
): Promise<EstadoCadastro> {
  const ator = await exigirPermissao("cadastros.gerenciar");
  const lido = lerServico(dados);
  if (!lido.success) return { erro: lido.error.issues[0].message };
  const v = lido.data;

  const repetido = await db.site.findFirst({
    where: { name: v.nome, id: { not: id } },
    select: { id: true },
  });
  if (repetido) return { erro: "Já existe outro serviço com este nome." };

  try {
    await db.site.update({
      where: { id },
      data: { name: v.nome, kind: v.tipo, uses: v.usos, dailyCoverage: v.cobertura, color: v.cor, inRoutine: v.rotina },
    });
  } catch {
    return { erro: "Serviço não encontrado." };
  }
  await registrarAuditoria({
    atorId: ator.id,
    acao: "servico.editado",
    entidade: "site",
    entidadeId: id,
    resumo: { tipo: v.tipo, usos: v.usos, cobertura: v.cobertura, ...(v.cor ? { cor: v.cor } : {}), ...(v.rotina ? { rotina: true } : {}) },
  });
  revalidatePath(CAMINHO);
  return { ok: "Serviço atualizado." };
}

export async function alternarServicoAtivo(id: string): Promise<EstadoCadastro> {
  const ator = await exigirPermissao("cadastros.gerenciar");
  const atual = await db.site.findUnique({ where: { id }, select: { active: true } });
  if (!atual) return { erro: "Serviço não encontrado." };

  await db.site.update({ where: { id }, data: { active: !atual.active } });
  await registrarAuditoria({
    atorId: ator.id,
    acao: atual.active ? "servico.desativado" : "servico.reativado",
    entidade: "site",
    entidadeId: id,
  });
  revalidatePath(CAMINHO);
  return { ok: atual.active ? "Serviço desativado." : "Serviço reativado." };
}

/**
 * Exclui o serviço de forma permanente. Se já houver estágios, plantões ou escalas diárias
 * nele, a exclusão é recusada (apagaria histórico): nesse caso, use Desativar.
 */
export async function excluirServico(id: string): Promise<EstadoCadastro> {
  const ator = await exigirPermissao("cadastros.gerenciar");

  const servico = await db.site.findUnique({ where: { id }, select: { id: true } });
  if (!servico) return { erro: "Serviço não encontrado." };

  const [estagios, plantoes, diarias] = await Promise.all([
    db.rotation.count({ where: { siteId: id } }),
    db.shift.count({ where: { siteId: id } }),
    db.dailyAssignment.count({ where: { siteId: id } }),
  ]);
  if (estagios + plantoes + diarias > 0) {
    return {
      erro: `Este serviço já tem ${estagios} estágio(s), ${plantoes} plantão(ões) e ${diarias} escala(s) diária(s). Para não perder o histórico, use Desativar.`,
    };
  }

  await db.site.delete({ where: { id } });
  await registrarAuditoria({ atorId: ator.id, acao: "servico.excluido", entidade: "site", entidadeId: id });
  revalidatePath(CAMINHO);
  return { ok: "Serviço excluído." };
}

const esquemaFeriado = z.object({
  data: z.string().refine((d) => paraDiaCalendario(d) !== null, "Informe uma data válida."),
  ate: z
    .string()
    .refine((d) => d === "" || paraDiaCalendario(d) !== null, "Informe uma data final válida."),
  nome: z.string().trim().min(2, "Informe o nome do feriado.").max(80),
});

/** Cadastra um feriado local de um dia ou de um período (um registro por dia, com o mesmo nome). */
export async function criarFeriado(_: EstadoCadastro, dados: FormData): Promise<EstadoCadastro> {
  const ator = await exigirPermissao("cadastros.gerenciar");
  const lido = esquemaFeriado.safeParse({
    data: dados.get("data"),
    ate: dados.get("ate") ?? "",
    nome: dados.get("nome"),
  });
  if (!lido.success) return { erro: lido.error.issues[0].message };

  const dias = diasDoPeriodo(lido.data.data, lido.data.ate, MAX_DIAS_FERIADO);
  if (!dias) {
    return lido.data.ate < lido.data.data
      ? { erro: "A data final deve ser igual ou posterior à inicial." }
      : { erro: `O período pode ter no máximo ${MAX_DIAS_FERIADO} dias.` };
  }
  const datas = dias.map((d) => paraDiaCalendario(d)!);
  const existentes = await db.holiday.findMany({ where: { date: { in: datas } }, select: { date: true } });
  if (existentes.length > 0) {
    const lista = existentes.map((e) => isoParaBr(e.date.toISOString().slice(0, 10))).join(", ");
    return {
      erro: existentes.length === 1 ? `Já existe um feriado em ${lista}.` : `Já existem feriados em ${lista}.`,
    };
  }

  const criados = await db.$transaction(
    datas.map((date) => db.holiday.create({ data: { date, name: lido.data.nome }, select: { id: true } })),
  );
  await registrarAuditoria({
    atorId: ator.id,
    acao: "feriado.criado",
    entidade: "holiday",
    entidadeId: criados[0].id,
    resumo: { inicio: dias[0], fim: dias.at(-1), dias: dias.length },
  });
  revalidatePath(CAMINHO);
  revalidatePath("/escalas/mes");
  const aviso = await avisoEscalaDiaria(datas);
  const ok = dias.length === 1 ? "Feriado cadastrado." : `Feriado cadastrado em ${dias.length} dias.`;
  return { ok: aviso ? `${ok} ${aviso}` : ok };
}

/** Exclui um feriado ou todos os dias de um período (lista de ids). */
export async function excluirFeriado(ids: string[]): Promise<EstadoCadastro> {
  const ator = await exigirPermissao("cadastros.gerenciar");
  const lidos = z.array(z.string().min(1)).min(1).max(MAX_DIAS_FERIADO).safeParse(ids);
  if (!lidos.success) return { erro: "Feriado não encontrado." };
  const existentes = await db.holiday.findMany({ where: { id: { in: lidos.data } }, select: { id: true, date: true } });
  if (existentes.length === 0) return { erro: "Feriado não encontrado." };

  await db.holiday.deleteMany({ where: { id: { in: existentes.map((e) => e.id) } } });
  const datas = existentes.map((e) => e.date.toISOString().slice(0, 10)).sort();
  await registrarAuditoria({
    atorId: ator.id,
    acao: "feriado.excluido",
    entidade: "holiday",
    entidadeId: existentes[0].id,
    resumo: { inicio: datas[0], fim: datas.at(-1), dias: datas.length },
  });
  revalidatePath(CAMINHO);
  return { ok: "Feriado excluído." };
}

/** Cadastra os feriados nacionais do ano que ainda não existem. */
export async function importarFeriados(_: EstadoCadastro, dados: FormData): Promise<EstadoCadastro> {
  const ator = await exigirPermissao("cadastros.gerenciar");
  const lido = z.coerce
    .number()
    .int()
    .min(2020, "Informe um ano entre 2020 e 2100.")
    .max(2100, "Informe um ano entre 2020 e 2100.")
    .safeParse(dados.get("ano"));
  if (!lido.success) return { erro: lido.error.issues[0].message };

  const ano = lido.data;
  const sugeridos = feriadosNacionais(ano).map((f) => ({
    date: paraDiaCalendario(f.data)!,
    name: f.nome,
  }));
  const resultado = await db.holiday.createMany({ data: sugeridos, skipDuplicates: true });

  await registrarAuditoria({
    atorId: ator.id,
    acao: "feriado.importado",
    entidade: "holiday",
    resumo: { ano, novos: resultado.count },
  });
  revalidatePath(CAMINHO);
  revalidatePath("/escalas/mes");
  if (resultado.count === 0) return { ok: `Os feriados nacionais de ${ano} já estavam cadastrados.` };
  const aviso = await avisoEscalaDiaria(sugeridos.map((s) => s.date));
  const ok = `${resultado.count} feriado(s) de ${ano} cadastrado(s). Revise a lista e acrescente os estaduais e municipais.`;
  return { ok: aviso ? `${ok} ${aviso}` : ok };
}
