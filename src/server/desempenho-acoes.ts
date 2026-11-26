"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPermissao } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/audit";
import { db } from "@/lib/db";
import { hojeBrasil } from "@/lib/datas";
import {
  anosOferecidos,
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
 * Exclui um quadrimestre. Nos próximos passos, notas, avaliações e feedbacks ficam ligados ao
 * quadrimestre e a exclusão passa a ser recusada quando houver algo lançado nele.
 */
export async function excluirQuadrimestre(id: string): Promise<EstadoDesempenho> {
  const ator = await exigirPermissao("desempenho.gerenciar");
  const existente = await db.academicTerm.findUnique({
    where: { id },
    select: { academicYear: true, number: true },
  });
  if (!existente) return { erro: "Quadrimestre não encontrado." };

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
