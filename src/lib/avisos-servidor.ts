import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import type { UsuarioSessao } from "@/lib/auth/sessao";
import type { PublicoAviso } from "@/lib/avisos";

export function hojeBrasil(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

/** Filtro do banco: avisos destinados ao usuário e ainda não expirados (a coordenação vê todos). */
export async function filtroDeAvisosVisiveis(usuario: UsuarioSessao): Promise<Prisma.AnnouncementWhereInput> {
  if (usuario.perfil === "COORDINATOR") return {};

  const perfil = await db.residentProfile.findUnique({ where: { userId: usuario.id }, select: { year: true } });
  const hoje = new Date(`${hojeBrasil()}T00:00:00Z`);
  return {
    AND: [
      {
        OR: [
          { audience: "ALL" },
          { audience: "ROLE", targetRole: usuario.perfil },
          ...(perfil ? [{ audience: "YEAR" as const, targetYear: perfil.year }] : []),
        ],
      },
      { OR: [{ expiresAt: null }, { expiresAt: { gte: hoje } }] },
    ],
  };
}

/** Quem deve receber e ler o aviso (usuários ativos), sem contar o autor. */
export async function destinatariosDoAviso(aviso: PublicoAviso, autorId: string): Promise<{ id: string; name: string }[]> {
  const base = { active: true, id: { not: autorId } };
  switch (aviso.audience) {
    case "ALL":
      return db.user.findMany({ where: base, select: { id: true, name: true }, orderBy: { name: "asc" } });
    case "YEAR":
      return db.user.findMany({
        where: { ...base, residentProfile: { is: { year: aviso.targetYear ?? undefined } } },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      });
    case "ROLE":
      return db.user.findMany({
        where: { ...base, role: aviso.targetRole ?? undefined },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      });
  }
}
