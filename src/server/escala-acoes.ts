"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPermissao } from "@/lib/auth/sessao";
import { exigirEditorDaEscala, type EditorDaEscala } from "@/lib/escala/editor-servidor";
import { registrarAuditoria } from "@/lib/audit";
import { db } from "@/lib/db";
import { hojeDia, paraDiaCalendario } from "@/lib/datas";
import { dataCurta, nomeDoMes } from "@/lib/escala/descricao";
import { COLUNAS_FOLGA, ROTULO_TURNO_FOLGA, ehColunaFolga, turnoAoRemover, turnosConflitam, type TurnoFolga } from "@/lib/escala/folga-turno";
import { idsPorPerfil, notificar } from "@/lib/notificacoes";
import { colunaAplicavel, diasEntre, diaDaSemanaNumero, fimPadrao, lerColuna } from "@/lib/escala/regras";
import {
  carregarRegrasFolga,
  diaIso,
  FOLGAS_PLANEJADAS_ATIVAS,
  gerarFolgasPlanejadas,
  limitesDoMes,
  paraDate,
} from "@/lib/escala/servico";

export type EstadoEscala = { erro?: string; ok?: string; aviso?: string };

function revalidarEscalas() {
  revalidatePath("/escalas", "layout");
  revalidatePath("/");
}

const dia = z.string().refine((d) => paraDiaCalendario(d) !== null, "Informe uma data válida.");

// ---------------------------------------------------------------------------
// Estágios e férias (rodízio)
// ---------------------------------------------------------------------------

const esquemaPeriodo = z
  .object({
    id: z.string().min(1).optional(),
    residenteId: z.string().min(1, "Escolha o residente."),
    tipo: z.enum(["STAGE", "VACATION"], { error: "Escolha estágio ou férias." }),
    servicoId: z.string().optional(),
    inicio: dia,
    fim: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.tipo === "STAGE" && !v.servicoId) {
      ctx.addIssue({ code: "custom", path: ["servicoId"], message: "Escolha o serviço do estágio." });
    }
    if (v.fim && paraDiaCalendario(v.fim) === null) {
      ctx.addIssue({ code: "custom", path: ["fim"], message: "Informe uma data final válida." });
    }
  });

export type DadosPeriodo = z.input<typeof esquemaPeriodo>;

/**
 * Cria (sem `id`) ou altera (com `id`) um estágio ou férias. Sem data final, dura 30 dias.
 * Períodos que se cruzam não bloqueiam: voltam como `aviso` para a coordenação conferir.
 */
export async function salvarPeriodo(dados: DadosPeriodo): Promise<EstadoEscala> {
  const ator = await exigirPermissao("escala.gerenciar");
  const lido = esquemaPeriodo.safeParse(dados);
  if (!lido.success) return { erro: lido.error.issues[0].message };
  const v = lido.data;

  const fim = v.fim || fimPadrao(v.inicio);
  if (fim < v.inicio) return { erro: "A data final não pode ser anterior à inicial." };

  const residente = await db.residentProfile.findUnique({
    where: { userId: v.residenteId },
    select: { user: { select: { active: true, role: true } } },
  });
  if (!residente || !residente.user.active || residente.user.role !== "RESIDENT") {
    return { erro: "Residente não encontrado, desativado ou egresso." };
  }

  if (v.tipo === "STAGE") {
    const servico = await db.site.findFirst({
      where: { id: v.servicoId, active: true, uses: { has: "ROTATION" } },
      select: { id: true },
    });
    if (!servico) return { erro: "Serviço inválido para estágio." };
  }

  const campos = {
    residentId: v.residenteId,
    type: v.tipo,
    siteId: v.tipo === "STAGE" ? v.servicoId : null,
    startDate: paraDate(v.inicio),
    endDate: paraDate(fim),
  };

  let periodoId: string;
  if (v.id) {
    try {
      await db.rotation.update({ where: { id: v.id }, data: campos });
    } catch {
      return { erro: "Período não encontrado." };
    }
    periodoId = v.id;
  } else {
    periodoId = (await db.rotation.create({ data: campos, select: { id: true } })).id;
  }

  await registrarAuditoria({
    atorId: ator.id,
    acao: v.id ? "rodizio.editado" : "rodizio.criado",
    entidade: "rotation",
    entidadeId: periodoId,
    resumo: { tipo: v.tipo, inicio: v.inicio, fim },
  });

  const cruzando = await db.rotation.count({
    where: {
      residentId: v.residenteId,
      id: { not: periodoId },
      startDate: { lte: paraDate(fim) },
      endDate: { gte: paraDate(v.inicio) },
    },
  });
  revalidarEscalas();
  return {
    ok: v.id ? "Período atualizado." : "Período cadastrado.",
    aviso: cruzando > 0 ? "Atenção: este período se sobrepõe a outro estágio ou férias do mesmo residente." : undefined,
  };
}

export async function excluirPeriodo(id: string): Promise<EstadoEscala> {
  const ator = await exigirPermissao("escala.gerenciar");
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
// Escala do mês: células (escalas diárias e plantões)
// ---------------------------------------------------------------------------

type Coluna = NonNullable<ReturnType<typeof lerColuna>>;

type Resultado = "criado" | "duplicado" | "inaplicavel";

/**
 * Escala um residente em uma coluna da tela em um dia. O plantão é criado sozinho
 * na primeira atribuição do dia e tipo, e some quando a última pessoa sai.
 */
async function escalarUmDia(
  atorId: string,
  coluna: Coluna,
  data: string,
  residenteId: string,
  feriados: ReadonlySet<string>,
  publicar = false,
): Promise<{ resultado: Resultado; folgasPuladas: number }> {
  // Residente liberado: entra publicado na hora. Coordenação: rascunho, até publicar o mês.
  const status = publicar ? ("PUBLISHED" as const) : ("DRAFT" as const);
  if (!colunaAplicavel(coluna.tipo, data, feriados)) return { resultado: "inaplicavel", folgasPuladas: 0 };

  if (coluna.tipo === "LOCAL") {
    const criada = await db.dailyAssignment.createMany({
      data: [{ date: paraDate(data), siteId: coluna.localId, residentId: residenteId, status }],
      skipDuplicates: true,
    });
    return { resultado: criada.count > 0 ? "criado" : "duplicado", folgasPuladas: 0 };
  }

  const plantao = await db.shift.upsert({
    where: { date_kind: { date: paraDate(data), kind: coluna.tipo } },
    create: { date: paraDate(data), kind: coluna.tipo },
    update: {},
    select: { id: true },
  });
  let atribuicaoId: string;
  try {
    const criada = await db.shiftAssignment.create({
      data: { shiftId: plantao.id, residentId: residenteId, createdById: atorId, status },
      select: { id: true },
    });
    atribuicaoId = criada.id;
  } catch {
    return { resultado: "duplicado", folgasPuladas: 0 };
  }
  const folgas = await gerarFolgasPlanejadas(atribuicaoId);
  return { resultado: "criado", folgasPuladas: folgas.puladas.length };
}

async function validarColunaEResidente(colunaTexto: string, residenteId: string) {
  const coluna = lerColuna(colunaTexto);
  if (!coluna) return { erro: "Coluna inválida." } as const;
  if (!residenteId) return { erro: "Escolha o residente." } as const;

  const residente = await db.residentProfile.findUnique({
    where: { userId: residenteId },
    select: { user: { select: { active: true, role: true } } },
  });
  if (!residente || !residente.user.active || residente.user.role !== "RESIDENT") return { erro: "Residente não encontrado, desativado ou egresso." } as const;

  if (coluna.tipo === "LOCAL") {
    const local = await db.site.findFirst({
      where: { id: coluna.localId, active: true, uses: { has: "DAILY" } },
      select: { id: true },
    });
    if (!local) return { erro: "Local inválido para escala diária." } as const;
  }
  return { coluna } as const;
}

async function feriadosEntre(inicio: string, fim: string): Promise<Set<string>> {
  const lista = await db.holiday.findMany({
    where: { date: { gte: paraDate(inicio), lte: paraDate(fim) } },
    select: { date: true },
  });
  return new Set(lista.map((f) => diaIso(f.date)));
}

/** Rótulo de quem alterou, nas mensagens ao residente afetado. */
const quemAlterou = (e: EditorDaEscala) => (e.coordenacao ? "A coordenação" : e.usuario.nome);

/**
 * Alteração feita por residente liberado entra publicada na hora: o residente afetado (se não for o
 * próprio) é avisado, porque não haverá o aviso de publicação do mês.
 */
async function avisarAlteracao(e: EditorDaEscala, residenteId: string, texto: string) {
  if (!e.liberado || residenteId === e.usuario.id) return;
  await notificar([residenteId], { tipo: "SCHEDULE_CHANGED", mensagem: `${e.usuario.nome} ${texto}`, link: "/escalas/minha" });
}

const liberacao = (e: EditorDaEscala) => (e.liberado ? { liberacao: true } : {});
const tipoTexto = (tipo: string) =>
  ({ LOCAL: "escala diária", DAY: "rotina 7h–19h", MORNING: "rotina 7h–13h", NIGHT: "escala do noturno" })[tipo] ?? "escala";

const ROTINA_INAPLICAVEL =
  "A rotina só é escalada em sábado e feriado. Em dia útil ela é de todos os que não estão escalados; domingo não tem escala.";
const MENSAGEM_INAPLICAVEL: Record<string, string> = {
  LOCAL: "Escalas diárias valem só em dias úteis (sem fim de semana e feriado).",
  DAY: ROTINA_INAPLICAVEL,
  MORNING: ROTINA_INAPLICAVEL,
  NIGHT: "Domingo não tem escala.",
};

/** Atribuição direta em uma célula da tabela (um dia, uma coluna, um residente). */
export async function escalarNaCelula(
  colunaTexto: string,
  data: string,
  residenteId: string,
): Promise<EstadoEscala> {
  const editor = await exigirEditorDaEscala();
  const ator = editor.usuario;
  if (paraDiaCalendario(data) === null) return { erro: "Data inválida." };

  const validado = await validarColunaEResidente(colunaTexto, residenteId);
  if ("erro" in validado) return { erro: validado.erro };

  const { resultado, folgasPuladas } = await escalarUmDia(
    ator.id,
    validado.coluna,
    data,
    residenteId,
    await feriadosEntre(data, data),
    editor.liberado,
  );
  if (resultado === "inaplicavel") return { erro: MENSAGEM_INAPLICAVEL[validado.coluna.tipo] ?? "Dia não vale para esta coluna." };
  if (resultado === "duplicado") return { erro: "Este residente já está nesta célula." };

  await registrarAuditoria({
    atorId: ator.id,
    acao: validado.coluna.tipo === "LOCAL" ? "diaria.criada" : "plantao.atribuido",
    entidade: validado.coluna.tipo === "LOCAL" ? "daily_assignment" : "shift_assignment",
    resumo: { quantidade: 1, de: data, ate: data, tipo: validado.coluna.tipo, ...liberacao(editor) },
  });
  await avisarAlteracao(editor, residenteId, `escalou você em ${dataCurta(data)} (${tipoTexto(validado.coluna.tipo)}).`);
  revalidarEscalas();
  return {
    ok: folgasPuladas ? `Residente escalado. ${folgasPuladas} folga(s) planejada(s) caíram em férias e não foram criadas.` : "Residente escalado.",
  };
}

const esquemaPeriodoEscala = z.object({
  coluna: z.string().min(1, "Escolha a coluna."),
  residente: z.string().min(1, "Escolha o residente."),
  inicio: dia,
  fim: z.string().optional(),
  semana: z.array(z.coerce.number().int().min(0).max(6)).min(1, "Marque ao menos um dia da semana."),
});

/** Escala o mesmo residente em vários dias de uma coluna; dias que não valem para a coluna ficam de fora. */
export async function escalarEmPeriodo(_: EstadoEscala, dados: FormData): Promise<EstadoEscala> {
  const editor = await exigirEditorDaEscala();
  const ator = editor.usuario;
  const lido = esquemaPeriodoEscala.safeParse({
    coluna: dados.get("coluna"),
    residente: dados.get("residente"),
    inicio: dados.get("inicio"),
    fim: (dados.get("fim") as string) || undefined,
    semana: dados.getAll("semana"),
  });
  if (!lido.success) return { erro: lido.error.issues[0].message };
  const v = lido.data;
  if (v.fim && paraDiaCalendario(v.fim) === null) return { erro: "Informe uma data final válida." };

  const fim = v.fim ?? v.inicio;
  if (fim < v.inicio) return { erro: "A data final não pode ser anterior à inicial." };
  const todos = diasEntre(v.inicio, fim);
  if (todos.length > 93) return { erro: "O período pode ter no máximo 93 dias." };

  if (ehColunaFolga(v.coluna)) return registrarFolga(editor, v.residente, v.inicio, fim, COLUNAS_FOLGA[v.coluna]);

  const validado = await validarColunaEResidente(v.coluna, v.residente);
  if ("erro" in validado) return { erro: validado.erro };

  const feriados = await feriadosEntre(v.inicio, fim);
  const dias = todos.filter((d) => v.semana.includes(diaDaSemanaNumero(d)) && colunaAplicavel(validado.coluna.tipo, d, feriados));
  if (dias.length === 0) return { erro: "Nenhum dia do período vale para esta coluna e os dias da semana marcados." };

  let criados = 0;
  let repetidos = 0;
  let folgasPuladas = 0;
  for (const d of dias) {
    const r = await escalarUmDia(ator.id, validado.coluna, d, v.residente, feriados, editor.liberado);
    if (r.resultado === "criado") criados++;
    else repetidos++;
    folgasPuladas += r.folgasPuladas;
  }

  await registrarAuditoria({
    atorId: ator.id,
    acao: validado.coluna.tipo === "LOCAL" ? "diaria.criada" : "plantao.atribuido",
    entidade: validado.coluna.tipo === "LOCAL" ? "daily_assignment" : "shift_assignment",
    resumo: { quantidade: criados, de: v.inicio, ate: fim, tipo: validado.coluna.tipo, ...liberacao(editor) },
  });
  if (criados > 0) {
    const periodo = fim === v.inicio ? dataCurta(v.inicio) : `${dataCurta(v.inicio)} a ${dataCurta(fim)}`;
    await avisarAlteracao(editor, v.residente, `escalou você em ${criados} dia(s) entre ${periodo} (${tipoTexto(validado.coluna.tipo)}).`);
  }
  revalidarEscalas();
  const partes = [`${criados} dia(s) escalado(s) ${editor.liberado ? "e publicado(s)" : "em rascunho"}`];
  if (repetidos) partes.push(`${repetidos} já estava(m) escalado(s)`);
  if (folgasPuladas) partes.push(`${folgasPuladas} folga(s) planejada(s) em férias não criada(s)`);
  return { ok: `${partes.join("; ")}.` };
}

/**
 * Registra uma folga (um dia ou um período) definida por quem edita a escala, já aprovada. O turno
 * pode ser o dia inteiro ou meio período (7h–13h ou 13h–19h).
 */
async function registrarFolga(
  editor: EditorDaEscala,
  residenteId: string,
  inicio: string,
  fim: string,
  turno: TurnoFolga = "FULL",
): Promise<EstadoEscala> {
  const atorId = editor.usuario.id;
  const residente = await db.residentProfile.findUnique({
    where: { userId: residenteId },
    select: { user: { select: { active: true, role: true } } },
  });
  if (!residente || !residente.user.active || residente.user.role !== "RESIDENT") return { erro: "Residente não encontrado, desativado ou egresso." };

  const sobrepostas = await db.leaveRequest.findMany({
    where: {
      residentId: residenteId,
      status: "APPROVED",
      startDate: { lte: paraDate(fim) },
      endDate: { gte: paraDate(inicio) },
    },
    select: { period: true },
  });
  if (sobrepostas.some((f) => turnosConflitam(f.period, turno))) {
    return { erro: "Este residente já está de folga neste turno em parte deste período." };
  }

  const criada = await db.leaveRequest.create({
    data: {
      residentId: residenteId,
      startDate: paraDate(inicio),
      endDate: paraDate(fim),
      origin: "MANUAL",
      period: turno,
      status: "APPROVED",
      leaveType: editor.coordenacao ? "Folga (definida pela coordenação)" : `Folga (definida por ${editor.usuario.nome})`,
      decidedById: atorId,
      decidedAt: new Date(),
    },
    select: { id: true },
  });
  const periodo = `${fim === inicio ? dataCurta(inicio) : `${dataCurta(inicio)} a ${dataCurta(fim)}`}${
    turno === "FULL" ? "" : ` (${ROTULO_TURNO_FOLGA[turno]})`
  }`;
  await notificar([residenteId], {
    tipo: "LEAVE_DECIDED",
    mensagem: `${quemAlterou(editor)} registrou uma folga para você em ${periodo}.`,
    link: "/escalas/folgas",
  });
  await registrarAuditoria({
    atorId,
    acao: "folga.registrada",
    entidade: "leave_request",
    entidadeId: criada.id,
    resumo: { inicio, fim, ...(turno === "FULL" ? {} : { turno: ROTULO_TURNO_FOLGA[turno] }), ...liberacao(editor) },
  });
  revalidarEscalas();
  return { ok: "Folga registrada." };
}

/** Adiciona uma folga de um dia na célula da tabela (coluna 7h–13h, 13h–19h ou dia inteiro). */
export async function adicionarFolga(data: string, residenteId: string, coluna: string = "FOLGA"): Promise<EstadoEscala> {
  const editor = await exigirEditorDaEscala();
  if (paraDiaCalendario(data) === null) return { erro: "Data inválida." };
  if (!residenteId) return { erro: "Escolha o residente." };
  if (!ehColunaFolga(coluna)) return { erro: "Coluna inválida." };
  return registrarFolga(editor, residenteId, data, data, COLUNAS_FOLGA[coluna]);
}

/**
 * Remove uma folga. Folga definida pela coordenação é apagada; folga planejada fica cancelada (para o
 * recálculo das regras não a recriar); pedido aprovado do residente fica cancelado e ele é avisado.
 * Tirada de uma coluna de meio turno (`coluna`), a folga de um dia inteiro só perde aquele turno.
 */
export async function removerFolga(id: string, coluna?: string): Promise<EstadoEscala> {
  const editor = await exigirEditorDaEscala();
  const ator = editor.usuario;
  const folga = await db.leaveRequest.findUnique({
    where: { id },
    select: {
      id: true,
      origin: true,
      status: true,
      residentId: true,
      startDate: true,
      endDate: true,
      period: true,
      shiftAssignment: { select: { status: true } },
    },
  });
  if (!folga || folga.status !== "APPROVED") return { erro: "Folga não encontrada." };
  // O residente liberado só mexe no que está publicado (rascunhos são da coordenação).
  if (editor.liberado && folga.shiftAssignment?.status === "DRAFT") return { erro: "Esta folga ainda é rascunho da coordenação." };

  const meio = coluna && ehColunaFolga(coluna) ? COLUNAS_FOLGA[coluna] : "FULL";
  const resto = meio === "FULL" ? null : turnoAoRemover(folga.period, meio);
  // Folga de um dia só: tirar um meio turno deixa o outro. Folga de vários dias sai inteira.
  if (resto && diaIso(folga.startDate) === diaIso(folga.endDate)) {
    await db.leaveRequest.update({ where: { id }, data: { period: resto } });
    const dia = dataCurta(diaIso(folga.startDate));
    const texto = `mudou a sua folga de ${dia} para ${ROTULO_TURNO_FOLGA[resto]}.`;
    if (folga.origin === "REQUESTED") {
      await notificar([folga.residentId], { tipo: "LEAVE_DECIDED", mensagem: `${quemAlterou(editor)} ${texto}`, link: "/escalas/folgas" });
    } else {
      await avisarAlteracao(editor, folga.residentId, texto);
    }
    await registrarAuditoria({
      atorId: ator.id,
      acao: "folga.removida",
      entidade: "leave_request",
      entidadeId: id,
      resumo: { turno: `ficou ${ROTULO_TURNO_FOLGA[resto]}`, ...liberacao(editor) },
    });
    revalidarEscalas();
    return { ok: `Folga mantida só de ${ROTULO_TURNO_FOLGA[resto]}.` };
  }

  if (folga.origin === "REQUESTED") {
    await db.leaveRequest.update({ where: { id }, data: { status: "CANCELLED" } });
    const ini = diaIso(folga.startDate);
    const fim = diaIso(folga.endDate);
    await notificar([folga.residentId], {
      tipo: "LEAVE_DECIDED",
      mensagem: `${quemAlterou(editor)} cancelou a sua folga de ${fim === ini ? dataCurta(ini) : `${dataCurta(ini)} a ${dataCurta(fim)}`}.`,
      link: "/escalas/folgas",
    });
  } else {
    if (folga.origin === "PLANNED") await db.leaveRequest.update({ where: { id }, data: { status: "CANCELLED" } });
    else await db.leaveRequest.delete({ where: { id } });
    await avisarAlteracao(editor, folga.residentId, `removeu a sua folga de ${dataCurta(diaIso(folga.startDate))}.`);
  }
  await registrarAuditoria({
    atorId: ator.id,
    acao: "folga.removida",
    entidade: "leave_request",
    entidadeId: id,
    ...(editor.liberado ? { resumo: liberacao(editor) } : {}),
  });
  revalidarEscalas();
  return { ok: "Folga removida." };
}

/** Remove um residente de um plantão; se o plantão ficar vazio, ele some. Folgas planejadas saem junto. */
export async function removerAtribuicao(id: string): Promise<EstadoEscala> {
  const editor = await exigirEditorDaEscala();
  const ator = editor.usuario;
  const atribuicao = await db.shiftAssignment.findUnique({
    where: { id },
    select: { shiftId: true, residentId: true, status: true, shift: { select: { date: true, kind: true } } },
  });
  if (!atribuicao) return { erro: "Atribuição não encontrada." };
  if (editor.liberado && atribuicao.status === "DRAFT") return { erro: "Esta escala ainda é rascunho da coordenação." };

  await db.shiftAssignment.delete({ where: { id } });
  const restantes = await db.shiftAssignment.count({ where: { shiftId: atribuicao.shiftId } });
  if (restantes === 0) await db.shift.delete({ where: { id: atribuicao.shiftId } });

  await registrarAuditoria({
    atorId: ator.id,
    acao: "plantao.desatribuido",
    entidade: "shift_assignment",
    entidadeId: id,
    ...(editor.liberado ? { resumo: liberacao(editor) } : {}),
  });
  await avisarAlteracao(editor, atribuicao.residentId, `tirou você da ${tipoTexto(atribuicao.shift.kind)} de ${dataCurta(diaIso(atribuicao.shift.date))}.`);
  revalidarEscalas();
  return { ok: "Residente removido." };
}

export async function removerDiaria(id: string): Promise<EstadoEscala> {
  const editor = await exigirEditorDaEscala();
  const ator = editor.usuario;
  const removida = await db.dailyAssignment.findUnique({ where: { id }, select: { residentId: true, date: true, status: true } });
  if (!removida) return { erro: "Escala não encontrada." };
  if (editor.liberado && removida.status === "DRAFT") return { erro: "Esta escala ainda é rascunho da coordenação." };
  const apagadas = await db.dailyAssignment.deleteMany({ where: { id } });
  if (apagadas.count === 0) return { erro: "Escala não encontrada." };
  await registrarAuditoria({
    atorId: ator.id,
    acao: "diaria.removida",
    entidade: "daily_assignment",
    entidadeId: id,
    ...(editor.liberado ? { resumo: liberacao(editor) } : {}),
  });
  await avisarAlteracao(editor, removida.residentId, `tirou você da escala diária de ${dataCurta(diaIso(removida.date))}.`);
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
    db.shiftAssignment.updateMany({
      where: { shift: { date: intervalo }, status: "DRAFT" },
      data: { status: "PUBLISHED" },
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
  const destinatarios = (await idsPorPerfil(["COORDINATOR", "PRECEPTOR", "RESIDENT"])).filter((id) => id !== ator.id);
  await notificar(destinatarios, {
    tipo: "SCHEDULE_PUBLISHED",
    mensagem: `A escala de ${nomeDoMes(mes)} foi publicada.`,
    link: `/escalas/mes?mes=${mes}`,
  });
  revalidarEscalas();
  return {
    ok: `Escala de ${nomeDoMes(mes)} publicada: ${plantoes.count} atribuição(ões) de plantão e ${diarias.count} de escala diária.`,
  };
}

// ---------------------------------------------------------------------------
// Regras de folga planejada
// ---------------------------------------------------------------------------

const esquemaRegra = z.object({
  ano: z.enum(["R1", "R2", "R3"]),
  tipoDia: z.enum(["SATURDAY", "SUNDAY", "HOLIDAY", "NIGHT_SHIFT"]),
  dias: z.coerce.number({ error: "Informe os dias." }).int().min(0, "Use de 0 a 7 dias.").max(7, "Use de 0 a 7 dias."),
});
const esquemaRegras = z.array(esquemaRegra).min(1, "Nenhuma alteração para salvar.").max(12);

/**
 * Salva de uma vez as regras alteradas (0 dias = sem folga). Cada mudança vai para a auditoria com o
 * valor anterior, para o histórico da tela. Salvar também confirma a regra (deixa de ser exemplo).
 */
export async function salvarRegrasFolga(valores: z.input<typeof esquemaRegras>): Promise<EstadoEscala> {
  const ator = await exigirPermissao("configuracoes.gerenciar");
  const lido = esquemaRegras.safeParse(valores);
  if (!lido.success) return { erro: lido.error.issues[0].message };

  const atuais = await db.leaveRule.findMany();
  const antes = new Map(atuais.map((r) => [`${r.year}|${r.dayType}`, r.active ? r.offsetDays : 0]));

  await db.$transaction(
    lido.data.map((v) =>
      db.leaveRule.upsert({
        where: { year_dayType: { year: v.ano, dayType: v.tipoDia } },
        create: { year: v.ano, dayType: v.tipoDia, offsetDays: v.dias, active: v.dias > 0, isExample: false },
        update: { offsetDays: v.dias, active: v.dias > 0, isExample: false },
      }),
    ),
  );
  for (const v of lido.data) {
    await registrarAuditoria({
      atorId: ator.id,
      acao: "regra_folga.editada",
      entidade: "leave_rule",
      resumo: { ano: v.ano, tipoDia: v.tipoDia, antes: antes.get(`${v.ano}|${v.tipoDia}`) ?? 0, dias: v.dias },
    });
  }
  revalidarEscalas();
  const n = lido.data.length;
  return { ok: `${n} regra${n > 1 ? "s" : ""} salva${n > 1 ? "s" : ""}. Recalcule as folgas para aplicar aos plantões já escalados.` };
}

/** A coordenação assume os valores atuais das regras ainda marcadas como exemplo. */
export async function confirmarRegrasExemplo(): Promise<EstadoEscala> {
  const ator = await exigirPermissao("configuracoes.gerenciar");
  const r = await db.leaveRule.updateMany({ where: { isExample: true }, data: { isExample: false } });
  if (r.count === 0) return { ok: "Não há valores de exemplo para confirmar." };
  await registrarAuditoria({
    atorId: ator.id,
    acao: "regra_folga.confirmada",
    entidade: "leave_rule",
    resumo: { regras: r.count },
  });
  revalidarEscalas();
  return { ok: `${r.count} regra${r.count > 1 ? "s" : ""} confirmada${r.count > 1 ? "s" : ""}.` };
}

/** Recalcula as folgas planejadas de todos os plantões atribuídos de hoje em diante. */
export async function recalcularFolgas(): Promise<EstadoEscala> {
  const ator = await exigirPermissao("configuracoes.gerenciar");
  if (!FOLGAS_PLANEJADAS_ATIVAS) return { erro: "A geração automática de folgas está desligada. Lance as folgas na Escala do mês." };
  // "Hoje" no fuso da residência (em UTC, entre 21h e meia-noite já seria amanhã).
  const hoje = hojeDia();
  const [atribuicoes, regras, feriados] = await Promise.all([
    db.shiftAssignment.findMany({ where: { shift: { date: { gte: hoje } } }, select: { id: true } }),
    carregarRegrasFolga(),
    db.holiday.findMany({ where: { date: { gte: hoje } }, select: { date: true } }),
  ]);
  const contexto = { regras, feriados: new Set(feriados.map((f) => diaIso(f.date))) };
  for (const a of atribuicoes) await gerarFolgasPlanejadas(a.id, contexto);

  await registrarAuditoria({
    atorId: ator.id,
    acao: "folgas.recalculadas",
    entidade: "leave_request",
    resumo: { atribuicoes: atribuicoes.length },
  });
  revalidarEscalas();
  return { ok: `Folgas recalculadas para ${atribuicoes.length} atribuição(ões) a partir de hoje.` };
}
