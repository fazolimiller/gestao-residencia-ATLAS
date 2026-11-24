import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";

type Entrada = {
  atorId: string | null;
  acao: string;
  entidade: string;
  entidadeId?: string;
  /** Somente identificadores e valores técnicos. Nunca nome, e-mail ou senha. */
  resumo?: Prisma.InputJsonValue;
};

export async function registrarAuditoria(e: Entrada) {
  await db.auditLog.create({
    data: {
      actorId: e.atorId,
      action: e.acao,
      entity: e.entidade,
      entityId: e.entidadeId,
      summary: e.resumo,
    },
  });
}
