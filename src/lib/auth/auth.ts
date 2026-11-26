import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/lib/db";

export const TAMANHO_MINIMO_SENHA = 10;

// Acesso pela rede local em desenvolvimento (`npm run dev -- --host`, ver scripts/dev.mjs).
const origensDaRede = (process.env.ATLAS_IPS_REDE ?? "")
  .split(",")
  .filter(Boolean)
  .map((ip) => `http://${ip}:${process.env.ATLAS_PORTA_DEV ?? "3000"}`);

export const auth = betterAuth({
  trustedOrigins: origensDaRede,
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    // Sem cadastro público: contas são criadas pela coordenação.
    disableSignUp: true,
    minPasswordLength: TAMANHO_MINIMO_SENHA,
    maxPasswordLength: 128,
  },
  user: {
    additionalFields: {
      role: { type: "string", input: false },
      active: { type: "boolean", input: false },
      mustChangePassword: { type: "boolean", input: false },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
    defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
  },
  // Limite de tentativas de login (por IP).
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      // 5 tentativas por minuto por IP. LOGIN_RATE_MAX só deve ser alterada em testes automatizados.
      "/sign-in/email": { window: 60, max: Number(process.env.LOGIN_RATE_MAX) || 5 },
    },
  },
  databaseHooks: {
    session: {
      create: {
        before: async (sessao) => {
          // Contas desativadas não abrem sessão.
          const usuario = await db.user.findUnique({
            where: { id: sessao.userId },
            select: { active: true },
          });
          if (!usuario?.active) return false;
          return { data: sessao };
        },
      },
    },
  },
  plugins: [nextCookies()],
});
