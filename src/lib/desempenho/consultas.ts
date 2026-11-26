import "server-only";
import { db } from "@/lib/db";
import type { ParametrosDesempenho } from "./regras";

/** Valores usados se a linha de parâmetros não existir (a migração já a cria com estes valores). */
const PADRAO: ParametrosDesempenho = { notaMinima: 7, pesoCoordenador: 10, pesoPreceptor: 1 };

export async function obterParametros(): Promise<ParametrosDesempenho> {
  const linha = await db.performanceSettings.findUnique({ where: { id: "default" } });
  if (!linha) return PADRAO;
  return {
    notaMinima: Number(linha.passingGrade),
    pesoCoordenador: linha.coordinatorWeight,
    pesoPreceptor: linha.preceptorWeight,
  };
}
