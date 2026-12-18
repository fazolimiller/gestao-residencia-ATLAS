import "server-only";
import { db } from "@/lib/db";

export type TipoNotificacao =
  | "LEAVE_DECIDED"
  | "SWAP_REQUESTED"
  | "SWAP_ANSWERED"
  | "SWAP_DELETED"
  | "ANNOUNCEMENT"
  | "PROJECT_ADDED"
  | "OCCURRENCE_CREATED"
  | "OCCURRENCE_ANSWERED"
  | "YEAR_ROLLOVER"
  | "ATTENDANCE_PENDING"
  | "ATTENDANCE_REVIEWED"
  | "SCHEDULE_CHANGED"
  | "SCHEDULE_EDIT_GRANTED"
  | "FEEDBACK_FINALIZED"
  | "EVALUATION_PUBLISHED";

/** Cria a mesma notificação para vários usuários. */
export async function notificar(
  destinatarios: string[],
  n: { tipo: TipoNotificacao; mensagem: string; link?: string; expiraEm?: Date },
) {
  let unicos = [...new Set(destinatarios)];
  if (unicos.length === 0) return;
  // Matrizes de escala (vagas sem nome) não recebem notificações: a pessoa que ocupar a vaga começa sem elas.
  const matrizes = await db.user.findMany({ where: { id: { in: unicos }, role: "PLACEHOLDER" }, select: { id: true } });
  if (matrizes.length > 0) {
    const fora = new Set(matrizes.map((m) => m.id));
    unicos = unicos.filter((id) => !fora.has(id));
    if (unicos.length === 0) return;
  }
  await db.notification.createMany({
    data: unicos.map((userId) => ({ userId, type: n.tipo, message: n.mensagem, link: n.link, expiresAt: n.expiraEm })),
  });
}

/** Filtro das notificações que ainda valem (sem validade ou com validade no futuro). */
export function notificacaoVigente(agora: Date) {
  return { OR: [{ expiresAt: null }, { expiresAt: { gt: agora } }] };
}

export async function idsPorPerfil(perfis: ("COORDINATOR" | "PRECEPTOR" | "RESIDENT")[]): Promise<string[]> {
  const usuarios = await db.user.findMany({
    where: { active: true, role: { in: perfis } },
    select: { id: true },
  });
  return usuarios.map((u) => u.id);
}
