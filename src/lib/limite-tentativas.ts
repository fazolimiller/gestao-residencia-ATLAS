import "server-only";
import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { db } from "@/lib/db";

/**
 * Limite de tentativas de login aplicado na ação do servidor (o limitador do Better Auth só vale
 * para o endereço HTTP dele, não para chamadas diretas de `auth.api`). Os contadores ficam no
 * banco, então valem com várias instâncias do app.
 *
 * Atenção em produção: o IP vem de `x-forwarded-for`/`x-real-ip`. Só confie nesses cabeçalhos se o
 * app estiver atrás de um proxy reverso seu, que os sobrescreva.
 */
const JANELA_MS = 60_000;
export const MAX_POR_PAR = Number(process.env.LOGIN_RATE_MAX) || 5; // IP + e-mail
export const MAX_POR_IP = (Number(process.env.LOGIN_RATE_MAX) || 5) * 4; // IP, qualquer e-mail

export async function obterIp(): Promise<string> {
  const h = await headers();
  const encaminhado = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return encaminhado || h.get("x-real-ip") || "desconhecido";
}

async function contar(chave: string): Promise<number> {
  const agora = Date.now();
  const linhas = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "rateLimit" ("id", "key", "count", "lastRequest")
    VALUES (${randomUUID()}, ${chave}, 1, ${agora}::bigint)
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN ${agora}::bigint - "rateLimit"."lastRequest" > ${JANELA_MS}::bigint
                     THEN 1 ELSE "rateLimit"."count" + 1 END,
      "lastRequest" = ${agora}::bigint
    RETURNING "count"`;
  return Number(linhas[0]?.count ?? 1);
}

/** Registra uma tentativa de login. Devolve `true` se passou do limite (bloquear). */
export async function tentativaDeLoginExcedeu(ip: string, email: string): Promise<boolean> {
  const porPar = await contar(`login:${ip}:${email}`);
  const porIp = await contar(`login-ip:${ip}`);
  return porPar > MAX_POR_PAR || porIp > MAX_POR_IP;
}

/** Login bem-sucedido: zera o contador do par IP + e-mail. */
export async function limparTentativas(ip: string, email: string): Promise<void> {
  await db.rateLimit.deleteMany({ where: { key: `login:${ip}:${email}` } });
}
