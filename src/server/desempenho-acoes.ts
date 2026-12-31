"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPermissao } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/audit";
import { db } from "@/lib/db";
import { hojeBrasil } from "@/lib/datas";
import {
  ANOS_ANTERIORES_LANCAMENTO,
  residentesDoQuadrimestre,
  versoesDoFormulario,
  type ResidenteLancamento,
} from "@/lib/desempenho/consultas";
import { mesmoConteudo, validarFormulario, type TipoFormulario } from "@/lib/desempenho/formularios";
import {
  lerNotasDigitadas,
  lerRecuperacoes,
  mesmasNotas,
  mesmasRecuperacoes,
  quadrimestresLancaveis,
  ROTULO_CAMPO,
  semNenhumaNota,
  type CampoNota,
  type Dimensao,
  type NotasDoQuadrimestre,
  type Recuperacoes,
} from "@/lib/desempenho/notas";
import {
  anosOferecidos,
  ehNumeroQuadrimestre,
  ANO_RESIDENCIA_MAXIMO,
  ANO_RESIDENCIA_MINIMO,
  NUMEROS_QUADRIMESTRE,
  rotuloAnoResidencia,
  rotuloQuadrimestre,
  validarParametros,
} from "@/lib/desempenho/regras";

export type EstadoDesempenho = { erro?: string; ok?: string };

const CAMINHO = "/desempenho/configuracoes";

const esquemaQuadrimestre = z.object({
  ano: z.coerce
    .number({ error: "Escolha o ano da residência." })
    .int()
    .min(ANO_RESIDENCIA_MINIMO, "Ano da residência inválido.")
    .max(ANO_RESIDENCIA_MAXIMO, "Ano da residência inválido."),
  // "todos" cria os três quadrimestres do ano de uma vez.
  numero: z.enum(["1", "2", "3", "todos"], { error: "Escolha o quadrimestre." }),
});

/** Cria um quadrimestre (ou os três de um ano), do ano da residência atual em diante. */
export async function criarQuadrimestre(_: EstadoDesempenho, dados: FormData): Promise<EstadoDesempenho> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  const lido = esquemaQuadrimestre.safeParse({ ano: dados.get("ano"), numero: dados.get("numero") });
  if (!lido.success) return { erro: lido.error.issues[0].message };
  const numeros = lido.data.numero === "todos" ? [...NUMEROS_QUADRIMESTRE] : [Number(lido.data.numero)];
  return gravarQuadrimestres(ator.id, lido.data.ano, numeros);
}

/** Atalho dos cartões: cria um quadrimestre que ainda falta no ano. */
export async function criarQuadrimestreDe(ano: number, numero: number): Promise<EstadoDesempenho> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  const lido = esquemaQuadrimestre.safeParse({ ano, numero: String(numero) });
  if (!lido.success || lido.data.numero === "todos") return { erro: "Quadrimestre inválido." };
  return gravarQuadrimestres(ator.id, lido.data.ano, [numero]);
}

async function gravarQuadrimestres(atorId: string, ano: number, numeros: number[]): Promise<EstadoDesempenho> {
  const permitidos = anosOferecidos(hojeBrasil());
  if (!permitidos.includes(ano)) {
    return {
      erro: `Escolha um ano da residência entre ${rotuloAnoResidencia(permitidos[0])} e ${rotuloAnoResidencia(permitidos[permitidos.length - 1])}.`,
    };
  }
  const resultado = await db.academicTerm.createMany({
    data: numeros.map((numero) => ({ academicYear: ano, number: numero, createdById: atorId })),
    skipDuplicates: true,
  });

  const anoRotulo = rotuloAnoResidencia(ano);
  if (resultado.count === 0) {
    return {
      erro:
        numeros.length === 1
          ? `O ${rotuloQuadrimestre(numeros[0] as 1 | 2 | 3)} de ${anoRotulo} já existe.`
          : `Os três quadrimestres de ${anoRotulo} já existem.`,
    };
  }

  await registrarAuditoria({
    atorId,
    acao: "quadrimestre.criado",
    entidade: "academic_term",
    resumo: { ano, numeros, novos: resultado.count },
  });
  revalidatePath("/desempenho", "layout");
  return {
    ok:
      resultado.count === 1
        ? `Quadrimestre de ${anoRotulo} criado.`
        : `${resultado.count} quadrimestres de ${anoRotulo} criados.`,
  };
}

/**
 * Exclui um quadrimestre. É recusado quando há notas lançadas nele (e, nos próximos passos,
 * avaliações e feedbacks).
 */
export async function excluirQuadrimestre(id: string): Promise<EstadoDesempenho> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  const existente = await db.academicTerm.findUnique({
    where: { id },
    select: { academicYear: true, number: true },
  });
  if (!existente) return { erro: "Quadrimestre não encontrado." };

  if (await db.termGrade.count({ where: { termId: id } })) {
    return { erro: "Há notas lançadas neste quadrimestre. Ele não pode ser excluído." };
  }
  if (await db.formRound.count({ where: { termId: id } })) {
    return { erro: "Há Avaliação ou Feedback aberto neste quadrimestre. Ele não pode ser excluído." };
  }
  await db.academicTerm.delete({ where: { id } });
  await registrarAuditoria({
    atorId: ator.id,
    acao: "quadrimestre.excluido",
    entidade: "academic_term",
    entidadeId: id,
    resumo: { ano: existente.academicYear, numero: existente.number },
  });
  revalidatePath("/desempenho", "layout");
  return { ok: "Quadrimestre excluído." };
}

/** Salva a nota mínima de aprovação e os pesos da avaliação. */
export async function salvarParametros(_: EstadoDesempenho, dados: FormData): Promise<EstadoDesempenho> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  const texto = (campo: string) => {
    const v = dados.get(campo);
    return typeof v === "string" ? v : "";
  };
  const lido = validarParametros({
    notaMinima: texto("notaMinima"),
    pesoCoordenador: texto("pesoCoordenador"),
    pesoPreceptor: texto("pesoPreceptor"),
  });
  if ("erro" in lido) return { erro: lido.erro };

  const p = lido.ok;
  const valores = {
    passingGrade: p.notaMinima,
    coordinatorWeight: p.pesoCoordenador,
    preceptorWeight: p.pesoPreceptor,
  };
  await db.performanceSettings.upsert({
    where: { id: "default" },
    create: { id: "default", ...valores },
    update: valores,
  });
  await registrarAuditoria({
    atorId: ator.id,
    acao: "parametros_desempenho.editados",
    entidade: "performance_settings",
    resumo: { notaMinima: p.notaMinima, pesoCoordenador: p.pesoCoordenador, pesoPreceptor: p.pesoPreceptor },
  });
  revalidatePath(CAMINHO);
  return { ok: "Parâmetros salvos." };
}

/**
 * Liga ou desliga a Prática provisória: ligada, as perguntas psicomotoras da Avaliação geram a nota
 * Prática e as demais, a Ético-profissional. Vale nas próximas publicações; as notas já publicadas não mudam.
 */
export async function definirPraticaProvisoria(ligar: boolean): Promise<EstadoDesempenho> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  if (typeof ligar !== "boolean") return { erro: "Opção inválida." };
  await db.performanceSettings.upsert({
    where: { id: "default" },
    create: { id: "default", practicalFromEvaluation: ligar },
    update: { practicalFromEvaluation: ligar },
  });
  await registrarAuditoria({
    atorId: ator.id,
    acao: "parametros_desempenho.editados",
    entidade: "performance_settings",
    resumo: { praticaDaAvaliacao: ligar },
  });
  revalidatePath("/desempenho", "layout");
  return { ok: ligar ? "Prática provisória ligada." : "Prática provisória desligada." };
}

// ---------------------------------------------------------------------------
// Histórico: lançamento de notas pela coordenação
// ---------------------------------------------------------------------------

/**
 * Salva as notas de todos os residentes em um quadrimestre (campo vazio = não lançado).
 * Grava só o que mudou. Em ano anterior, o quadrimestre é criado na hora, só para guardar as notas.
 */
export async function salvarNotasDoQuadrimestre(
  anoResidencia: number,
  numero: number,
  _: EstadoDesempenho,
  dados: FormData,
): Promise<EstadoDesempenho> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  const hoje = hojeBrasil();
  const lancavel = quadrimestresLancaveis(hoje, ANOS_ANTERIORES_LANCAMENTO).some(
    (q) => q.anoResidencia === anoResidencia && q.numero === numero,
  );
  if (!lancavel || !ehNumeroQuadrimestre(numero)) {
    return { erro: "Não é possível lançar notas neste quadrimestre." };
  }

  // A lista de residentes vem do servidor; campos de outras pessoas enviados no formulário são ignorados.
  const residentes = await residentesDoQuadrimestre(anoResidencia, numero, hoje);
  const mudancas: { residente: ResidenteLancamento; notas: NotasDoQuadrimestre; recuperacoes: Recuperacoes }[] = [];
  for (const r of residentes) {
    const texto = (campo: CampoNota) => {
      const v = dados.get(`${r.id}:${campo}`);
      return typeof v === "string" ? v : "";
    };
    const lido = lerNotasDigitadas({
      provaCoordenador: texto("provaCoordenador"),
      provaSba: texto("provaSba"),
      pratica: texto("pratica"),
      etica: texto("etica"),
    });
    if ("erro" in lido) {
      return { erro: `${r.nome}: ${ROTULO_CAMPO[lido.erro]} deve ser uma nota de 0 a 10, com até duas casas decimais.` };
    }
    const recuperacao = (d: Dimensao) => {
      const v = dados.get(`${r.id}:recuperacao-nota:${d}`);
      return { marcada: dados.get(`${r.id}:recuperacao:${d}`) === "sim", nota: typeof v === "string" ? v : "" };
    };
    const recuperacoes = lerRecuperacoes(
      { teorica: recuperacao("teorica"), pratica: recuperacao("pratica"), etica: recuperacao("etica") },
      lido.ok,
    );
    if ("erro" in recuperacoes) return { erro: `${r.nome}: ${recuperacoes.erro}` };
    const antes = r.notas;
    const iguais = antes ? mesmasNotas(antes, lido.ok) : semNenhumaNota(lido.ok);
    if (iguais && mesmasRecuperacoes(r.recuperacoes, recuperacoes.ok)) continue;
    mudancas.push({ residente: r, notas: lido.ok, recuperacoes: recuperacoes.ok });
  }

  if (mudancas.length === 0) return { ok: "Nenhuma alteração para salvar." };

  await db.$transaction(async (tx) => {
    const termo = await tx.academicTerm.upsert({
      where: { academicYear_number: { academicYear: anoResidencia, number: numero } },
      create: { academicYear: anoResidencia, number: numero, createdById: ator.id },
      update: {},
      select: { id: true },
    });
    for (const { residente, notas, recuperacoes } of mudancas) {
      const chave = { termId_residentId: { termId: termo.id, residentId: residente.id } };
      if (semNenhumaNota(notas)) {
        await tx.termGrade.deleteMany({ where: { termId: termo.id, residentId: residente.id } });
        continue;
      }
      const valores = {
        coordinatorExam: notas.provaCoordenador,
        sbaExam: notas.provaSba,
        practical: notas.pratica,
        // Alterada à mão, deixa de ser a provisória da Avaliação.
        practicalFromEvaluation: residente.praticaDaAvaliacao && residente.notas?.pratica === notas.pratica,
        ethical: notas.etica,
        theoryRecovery: recuperacoes.teorica !== null,
        theoryRecoveryGrade: recuperacoes.teorica?.nota ?? null,
        practicalRecovery: recuperacoes.pratica !== null,
        practicalRecoveryGrade: recuperacoes.pratica?.nota ?? null,
        ethicalRecovery: recuperacoes.etica !== null,
        ethicalRecoveryGrade: recuperacoes.etica?.nota ?? null,
        updatedById: ator.id,
      };
      await tx.termGrade.upsert({
        where: chave,
        create: { termId: termo.id, residentId: residente.id, residentYear: residente.anoResidente, ...valores },
        update: valores,
      });
    }
  });

  // Auditoria sem as notas (dado sensível): só quem teve lançamento alterado.
  await registrarAuditoria({
    atorId: ator.id,
    acao: "notas.lancadas",
    entidade: "term_grade",
    resumo: { ano: anoResidencia, numero, residentes: mudancas.map((m) => m.residente.id), comRecuperacao: mudancas.filter((m) => Object.values(m.recuperacoes).some((x) => x !== null)).length },
  });
  revalidatePath("/desempenho", "layout");
  return {
    ok:
      mudancas.length === 1
        ? "Notas de 1 residente salvas."
        : `Notas de ${mudancas.length} residentes salvas.`,
  };
}

// ---------------------------------------------------------------------------
// Formulários versionados (Avaliação e Feedback)
// ---------------------------------------------------------------------------

const esquemaConteudo = z.object({
  titulo: z.string().max(500),
  instrucoes: z.string().max(5000),
  permiteComentario: z.boolean(),
  perguntas: z
    .array(
      z.object({
        tipo: z.enum(["nota", "aberta"]).optional(),
        titulo: z.string().max(1000),
        descricao: z.string().max(5000),
        secao: z.string().max(1000).optional(),
      }),
    )
    .max(100),
});

const esquemaTipo = z.enum(["EVALUATION", "FEEDBACK"]);

function revalidarFormularios() {
  revalidatePath("/desempenho/formularios", "layout");
}

/** Salva o rascunho do formulário (cria um, com o próximo número de versão, se não houver). */
export async function salvarRascunhoFormulario(
  tipoBruto: TipoFormulario,
  entrada: z.input<typeof esquemaConteudo>,
): Promise<EstadoDesempenho> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  const tipo = esquemaTipo.safeParse(tipoBruto);
  const bruto = esquemaConteudo.safeParse(entrada);
  if (!tipo.success || !bruto.success) return { erro: "Dados do formulário inválidos." };
  const lido = validarFormulario(bruto.data, tipo.data);
  if ("erro" in lido) return { erro: lido.erro };
  const c = lido.ok;

  const numero = await db.$transaction(async (tx) => {
    const rascunho = await tx.formVersion.findFirst({ where: { kind: tipo.data, publishedAt: null } });
    // No Feedback, o texto livre vem das perguntas abertas (sem o comentário no fim).
    const dados = {
      title: c.titulo,
      instructions: c.instrucoes,
      allowComment: tipo.data === "FEEDBACK" ? false : c.permiteComentario,
    };
    const perguntas = c.perguntas.map((p, i) => ({
      position: i + 1,
      kind: p.tipo === "aberta" ? ("TEXT" as const) : ("SCALE" as const),
      title: p.titulo,
      description: p.descricao,
      section: p.secao,
    }));
    if (rascunho) {
      await tx.formQuestion.deleteMany({ where: { versionId: rascunho.id } });
      await tx.formVersion.update({
        where: { id: rascunho.id },
        data: { ...dados, questions: { create: perguntas } },
      });
      return rascunho.version;
    }
    const ultima = await tx.formVersion.aggregate({ where: { kind: tipo.data }, _max: { version: true } });
    const proxima = (ultima._max.version ?? 0) + 1;
    await tx.formVersion.create({
      data: { kind: tipo.data, version: proxima, createdById: ator.id, ...dados, questions: { create: perguntas } },
    });
    return proxima;
  });

  await registrarAuditoria({
    atorId: ator.id,
    acao: "formulario.rascunho_salvo",
    entidade: "form_version",
    resumo: { tipo: tipo.data, versao: numero, perguntas: c.perguntas.length },
  });
  revalidarFormularios();
  return { ok: `Rascunho da versão ${numero} salvo. Ele só vale depois de publicado.` };
}

/** Publica o rascunho: ele vira a versão em uso nos próximos quadrimestres abertos. */
export async function publicarRascunhoFormulario(tipoBruto: TipoFormulario): Promise<EstadoDesempenho> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  const tipo = esquemaTipo.safeParse(tipoBruto);
  if (!tipo.success) return { erro: "Formulário inválido." };

  const { publicadas, rascunho } = await versoesDoFormulario(tipo.data);
  if (!rascunho) return { erro: "Não há rascunho para publicar." };
  const atual = publicadas[0];
  if (atual && mesmoConteudo(rascunho, atual)) {
    return { erro: `O rascunho é igual à versão ${atual.numero}. Altere algo ou descarte o rascunho.` };
  }

  await db.formVersion.update({ where: { id: rascunho.id }, data: { publishedAt: new Date() } });
  await registrarAuditoria({
    atorId: ator.id,
    acao: "formulario.publicado",
    entidade: "form_version",
    entidadeId: rascunho.id,
    resumo: { tipo: tipo.data, versao: rascunho.numero },
  });
  revalidarFormularios();
  return { ok: `Versão ${rascunho.numero} publicada.` };
}

/** Descarta o rascunho (a versão publicada continua valendo). */
export async function descartarRascunhoFormulario(tipoBruto: TipoFormulario): Promise<EstadoDesempenho> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  const tipo = esquemaTipo.safeParse(tipoBruto);
  if (!tipo.success) return { erro: "Formulário inválido." };
  const apagados = await db.formVersion.deleteMany({ where: { kind: tipo.data, publishedAt: null } });
  if (apagados.count === 0) return { erro: "Não há rascunho para descartar." };
  await registrarAuditoria({
    atorId: ator.id,
    acao: "formulario.rascunho_descartado",
    entidade: "form_version",
    resumo: { tipo: tipo.data },
  });
  revalidarFormularios();
  return { ok: "Rascunho descartado." };
}
