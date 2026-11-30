import "server-only";
import { db } from "@/lib/db";

export type ResidenteResumo = { id: string; nome: string; ano: "R1" | "R2" | "R3" };

export async function listarResidentes(): Promise<ResidenteResumo[]> {
  const perfis = await db.residentProfile.findMany({
    where: { user: { active: true, role: "RESIDENT" } },
    select: { userId: true, year: true, user: { select: { name: true } } },
  });
  return perfis
    .map((p) => ({ id: p.userId, nome: p.user.name, ano: p.year }))
    .sort((a, b) => a.ano.localeCompare(b.ano) || a.nome.localeCompare(b.nome, "pt-BR"));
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
