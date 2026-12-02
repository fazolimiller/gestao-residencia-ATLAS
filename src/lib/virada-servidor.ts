import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { hojeBrasil } from "@/lib/datas";
import { idsPorPerfil, notificar } from "@/lib/notificacoes";
import { anoDaCasa, cicloDaData, fimDoCicloAnterior, mudancasDaVirada, resumoDaVirada } from "@/lib/virada-ano";

/** Ciclo já conferido neste processo: depois da primeira vez, nem consulta o banco. */
let cicloConferido: number | null = null;

/**
 * Aplica a virada do ano (01/03) uma única vez por ciclo, no primeiro acesso a partir dessa data.
 * Não há agendador no Cloud Run; por isso a virada acontece no acesso. A linha em `annual_rollover`
 * (chave = ciclo) garante uma só aplicação, mesmo com várias instâncias ao mesmo tempo.
 */
export async function aplicarViradaSePreciso(): Promise<void> {
  const ciclo = cicloDaData(hojeBrasil());
  if (cicloConferido === ciclo) return;

  if (await db.annualRollover.findUnique({ where: { cycleYear: ciclo }, select: { cycleYear: true } })) {
    cicloConferido = ciclo;
    return;
  }

  // Externos (ano "E") não mudam na virada.
  const residentes = await db.residentProfile.findMany({
    where: { user: { role: "RESIDENT", active: true }, year: { in: ["R1", "R2", "R3"] } },
    select: { userId: true, year: true, startDate: true, user: { select: { createdAt: true } } },
  });
  const mudancas = mudancasDaVirada(
    residentes.map((r) => ({
      id: r.userId,
      ano: anoDaCasa(r.year) ?? "R1", // a consulta já deixou os Externos de fora
      inicio: r.startDate.toISOString().slice(0, 10),
      criadoEm: r.user.createdAt,
    })),
    ciclo,
  );
  const contagem = {
    R1paraR2: mudancas.filter((m) => m.de === "R1").length,
    R2paraR3: mudancas.filter((m) => m.de === "R2").length,
    R3concluiu: mudancas.filter((m) => m.de === "R3").length,
  };
  const conclusao = new Date(`${fimDoCicloAnterior(ciclo)}T00:00:00Z`);
  const ids = (de: string) => mudancas.filter((m) => m.de === de).map((m) => m.id);

  try {
    await db.$transaction([
      // Primeiro a linha do ciclo: se outra instância já aplicou, a chave primária derruba esta.
      db.annualRollover.create({ data: { cycleYear: ciclo, summary: contagem } }),
      // A ordem importa: o R2 vira R3 antes de o R1 virar R2.
      db.user.updateMany({ where: { id: { in: ids("R3") } }, data: { role: "GRADUATE" } }),
      db.residentProfile.updateMany({ where: { userId: { in: ids("R3") } }, data: { endDate: conclusao } }),
      db.residentProfile.updateMany({ where: { userId: { in: ids("R2") } }, data: { year: "R3" } }),
      db.residentProfile.updateMany({ where: { userId: { in: ids("R1") } }, data: { year: "R2" } }),
      db.auditLog.create({
        data: {
          actorId: null,
          action: "residencia.virada_ano",
          entity: "annual_rollover",
          entityId: String(ciclo),
          summary: { ...contagem, origem: "automática" },
        },
      }),
    ]);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      cicloConferido = ciclo; // outra instância aplicou ao mesmo tempo
      return;
    }
    throw e;
  }
  cicloConferido = ciclo;

  if (mudancas.length > 0) {
    await notificar(await idsPorPerfil(["COORDINATOR"]), {
      tipo: "YEAR_ROLLOVER",
      mensagem: resumoDaVirada(mudancas, ciclo),
      link: "/admin/usuarios?perfil=RESIDENT",
    });
  }
}
