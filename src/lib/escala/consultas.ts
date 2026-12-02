import "server-only";
import { db } from "@/lib/db";
import type { AnoResidencia } from "@/lib/escala/regras/tipos";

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
