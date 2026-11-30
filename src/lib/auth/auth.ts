import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/lib/db";
import { registrarAuditoria } from "@/lib/audit";
import { credenciaisGoogle, PROVEDOR_GOOGLE, semTokens } from "@/lib/auth/google";
import { dadosDoTokenGoogle } from "@/lib/perfil";

export const TAMANHO_MINIMO_SENHA = 10;

// Acesso pela rede local em desenvolvimento (`npm run dev -- --host`, ver scripts/dev.mjs).
const origensDaRede = (process.env.ATLAS_IPS_REDE ?? "")
  .split(",")
  .filter(Boolean)
  .map((ip) => `http://${ip}:${process.env.ATLAS_PORTA_DEV ?? "3000"}`);

// Login com Google: só liga quando GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET estão definidos.
const google = credenciaisGoogle(process.env);
export const loginGoogleAtivo = google !== null;

/**
 * Guarda em `user.image` a foto do perfil Google, lida do id_token antes de ele ser descartado.
 * No vínculo vem o id do usuário; nos logins seguintes, achamos a conta pelo id da conta Google.
 */
async function guardarFotoGoogle(idToken: unknown, usuarioId?: string) {
  const dados = dadosDoTokenGoogle(idToken);
  if (!dados?.foto) return;
  try {
    if (usuarioId) {
      await db.user.update({ where: { id: usuarioId }, data: { image: dados.foto } });
    } else {
      await db.user.updateMany({
        where: { accounts: { some: { providerId: PROVEDOR_GOOGLE, accountId: dados.sub } } },
        data: { image: dados.foto },
      });
    }
  } catch {
    // A foto é um detalhe: nunca impede o login.
  }
}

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
  socialProviders: google
    ? {
        google: {
          ...google,
          // Sem cadastro pelo Google: só entra quem a coordenação já cadastrou com o mesmo e-mail.
          disableImplicitSignUp: true,
          prompt: "select_account",
        },
      }
    : {},
  account: {
    accountLinking: {
      // Vincula a conta Google ao usuário existente de mesmo e-mail, desde que o Google
      // confirme que o e-mail foi verificado (o Google não entra em trustedProviders).
      enabled: true,
      // Não troca nome nem foto cadastrados pela coordenação.
      updateUserInfoOnLink: false,
    },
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
    account: {
      // O Google só autentica: não guardamos tokens de acesso.
      create: {
        before: async (conta) => {
          if (conta.providerId === PROVEDOR_GOOGLE) await guardarFotoGoogle(conta.idToken, conta.userId);
          return { data: semTokens(conta) };
        },
        after: async (conta) => {
          if (conta.providerId !== PROVEDOR_GOOGLE) return;
          await registrarAuditoria({
            atorId: conta.userId,
            acao: "conta_google.vinculada",
            entidade: "user",
            entidadeId: conta.userId,
          });
        },
      },
      update: {
        // A cada login pelo Google, atualiza a foto (a pessoa pode tê-la trocado no Google).
        before: async (conta) => {
          await guardarFotoGoogle(conta.idToken);
          return { data: semTokens(conta) };
        },
      },
    },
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
