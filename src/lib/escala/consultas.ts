import "server-only";
import { db } from "@/lib/db";
import { hojeBrasil } from "@/lib/datas";
import type { AnoResidencia } from "@/lib/escala/regras/tipos";
import { paraDate } from "@/lib/escala/servico";
import { anoNoCiclo, cicloDaData, cicloDeReferencia, fimDoCiclo, inicioDoCiclo } from "@/lib/virada-ano";

export type ResidenteResumo = { id: string; nome: string; ano: AnoResidencia };

/** Ordem dos anos nas listas: R1, R2, R3 e, por último, os Externos. */
const ORDEM_ANO: Record<AnoResidencia, number> = { R1: 0, R2: 1, R3: 2, E: 3 };

export async function listarResidentes(): Promise<ResidenteResumo[]> {
  const perfis = await db.residentProfile.findMany({
    where: { user: { active: true, role: "RESIDENT" } },
    select: { userId: true, year: true, user: { select: { name: true } } },
  });
  return perfis
    .map((p) => ({ id: p.userId, nome: p.user.name, ano: p.year }))
    .sort((a, b) => ORDEM_ANO[a.ano] - ORDEM_ANO[b.ano] || a.nome.localeCompare(b.nome, "pt-BR"));
}

export type ResidenteDoCiclo = ResidenteResumo & {
  /** Matriz de escala: vaga de um R1 que ainda não tem nome. */
  matriz: boolean;
  /** Pode receber escala (residente ativo ou matriz). Egressos aparecem só para consulta. */
  editavel: boolean;
};

/**
 * Quem está na residência no `ciclo` (01/03 a 28 ou 29/02), com o ano que tem nesse ciclo: o residente
 * de hoje aparece como R2 no ciclo seguinte; quem já concluiu aparece nos ciclos em que estava aqui; as
 * matrizes, a partir do ciclo em que começam. Os desativados ficam de fora, como antes.
 */
export async function listarResidentesDoCiclo(ciclo: number): Promise<ResidenteDoCiclo[]> {
  const inicio = paraDate(inicioDoCiclo(ciclo));
  const fim = paraDate(fimDoCiclo(ciclo));
  const perfis = await db.residentProfile.findMany({
    where: {
      startDate: { lte: fim },
      OR: [{ endDate: null }, { endDate: { gte: inicio } }],
      user: {
        OR: [{ role: "RESIDENT", active: true }, { role: "PLACEHOLDER" }, { role: "GRADUATE" }],
      },
    },
    select: { userId: true, year: true, startDate: true, endDate: true, user: { select: { name: true, role: true } } },
  });
  const cicloAtual = cicloDaData(hojeBrasil());
  return perfis
    .flatMap((p) => {
      const tipo = p.user.role === "PLACEHOLDER" ? "PLACEHOLDER" : p.user.role === "GRADUATE" ? "GRADUATE" : "RESIDENT";
      const ref = cicloDeReferencia(
        { tipo, inicio: p.startDate.toISOString().slice(0, 10), fim: p.endDate ? p.endDate.toISOString().slice(0, 10) : null },
        cicloAtual,
      );
      // Egressos só aparecem nos ciclos já encerrados (consulta); do ciclo de hoje em diante, saem da escala.
      if (tipo === "GRADUATE" && ciclo >= cicloAtual) return [];
      const ano = anoNoCiclo(p.year, ref, ciclo);
      if (!ano) return [];
      return [{ id: p.userId, nome: p.user.name, ano, matriz: tipo === "PLACEHOLDER", editavel: tipo !== "GRADUATE" }];
    })
    .sort(
      (a, b) =>
        ORDEM_ANO[a.ano] - ORDEM_ANO[b.ano] ||
        Number(a.matriz) - Number(b.matriz) ||
        a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }),
    );
}

export async function listarLocais(uso: "ROTATION" | "DAILY" | "SHIFT") {
  return db.site.findMany({
    where: { active: true, uses: { has: uso } },
    orderBy: { name: "asc" },
    select: { id: true, name: true, kind: true, dailyCoverage: true },
  });
}

/** Mapas id -> nome, usados na descrição dos alertas. */
export async function mapasDeNomes() {
  const [residentes, locais] = await Promise.all([
    db.residentProfile.findMany({ select: { userId: true, user: { select: { name: true } } } }),
    db.site.findMany({ select: { id: true, name: true } }),
  ]);
  return {
    residentes: new Map(residentes.map((r) => [r.userId, r.user.name])),
    locais: new Map(locais.map((l) => [l.id, l.name])),
  };
}
