import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import type { UsuarioSessao } from "@/lib/auth/sessao";
import { avisoExpirado, rotuloPublico, type PublicoAviso } from "@/lib/avisos";
import { formatarData, formatarDiaCalendario, hojeBrasil, hojeDia } from "@/lib/datas";
import { diaIso } from "@/lib/escala/servico";
import type { ItemAviso } from "@/lib/avisos";
import { ehPerfil } from "@/lib/rbac/permissoes";

/** Filtro do banco: avisos destinados ao usuário e ainda não expirados (a coordenação vê todos). */
export async function filtroDeAvisosVisiveis(usuario: UsuarioSessao): Promise<Prisma.AnnouncementWhereInput> {
  if (usuario.perfil === "COORDINATOR") return {};

  const perfil = await db.residentProfile.findUnique({ where: { userId: usuario.id }, select: { year: true } });
  const hoje = hojeDia();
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
  // Egressos não recebem avisos novos.
  const base = { active: true, id: { not: autorId }, role: { notIn: ["GRADUATE", "PLACEHOLDER"] as ("GRADUATE" | "PLACEHOLDER")[] } };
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

/** Avisos visíveis ao usuário, já prontos para a tela (a coordenação recebe também os dados de gestão). */
export async function carregarAvisos(usuario: UsuarioSessao): Promise<ItemAviso[]> {
  const coordenacao = usuario.perfil === "COORDINATOR";
  const hoje = hojeBrasil();

  const avisos = await db.announcement.findMany({
    where: await filtroDeAvisosVisiveis(usuario),
    orderBy: [{ pinned: "desc" }, { publishedAt: "desc" }],
    take: 100,
    include: {
      author: { select: { name: true } },
      reads: { select: { userId: true } },
    },
  });

  const itens: ItemAviso[] = [];
  for (const a of avisos) {
    const publico = { audience: a.audience, targetYear: a.targetYear, targetRole: ehPerfil(a.targetRole) ? a.targetRole : null };
    const expiraEm = a.expiresAt ? diaIso(a.expiresAt) : null;

    let gestao: ItemAviso["gestao"];
    if (coordenacao) {
      const destinatarios = await destinatariosDoAviso(publico, a.authorId);
      const leram = new Set(a.reads.map((r) => r.userId));
      gestao = {
        lidos: destinatarios.filter((d) => leram.has(d.id)).length,
        total: destinatarios.length,
        faltam: destinatarios.filter((d) => !leram.has(d.id)).map((d) => d.name),
        valores: {
          id: a.id,
          titulo: a.title,
          texto: a.body,
          categoria: a.category,
          dataEvento: a.eventDate ? diaIso(a.eventDate) : "",
          publico: a.audience,
          ano: a.targetYear ?? "R1",
          perfil: a.targetRole ?? "RESIDENT",
          fixado: a.pinned,
          expiraEm: expiraEm ?? "",
        },
      };
    }

    itens.push({
      id: a.id,
      titulo: a.title,
      texto: a.body,
      categoria: a.category,
      publicoRotulo: rotuloPublico(publico),
      publicadoEm: formatarData(a.publishedAt),
      autor: a.author.name,
      dataEvento: a.eventDate ? formatarDiaCalendario(a.eventDate) : null,
      fixado: a.pinned,
      expirado: avisoExpirado(expiraEm, hoje),
      expiraEm: a.expiresAt ? formatarDiaCalendario(a.expiresAt) : null,
      lido: coordenacao ? true : a.reads.some((r) => r.userId === usuario.id),
      gestao,
    });
  }
  return itens;
}
