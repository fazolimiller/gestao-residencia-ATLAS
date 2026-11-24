"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirUsuario } from "@/lib/auth/sessao";
import { db } from "@/lib/db";

/** Marca como lida uma notificação do próprio usuário. */
export async function marcarLida(id: string): Promise<void> {
  const usuario = await exigirUsuario();
  z.string().min(1).parse(id);
  await db.notification.updateMany({
    where: { id, userId: usuario.id, readAt: null },
    data: { readAt: new Date() },
  });
  revalidatePath("/", "layout");
}

export async function marcarTodasLidas(): Promise<void> {
  const usuario = await exigirUsuario();
  await db.notification.updateMany({
    where: { userId: usuario.id, readAt: null },
    data: { readAt: new Date() },
  });
  revalidatePath("/", "layout");
}
