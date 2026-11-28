"use server";

import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { APIError } from "better-auth/api";
import { auth, loginGoogleAtivo, TAMANHO_MINIMO_SENHA } from "@/lib/auth/auth";
import { PROVEDOR_GOOGLE } from "@/lib/auth/google";
import { obterUsuario } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/audit";
import { db } from "@/lib/db";
import { TERMO_VERSAO } from "@/lib/termo";
import { limparTentativas, obterIp, tentativaDeLoginExcedeu } from "@/lib/limite-tentativas";

export type EstadoForm = { erro?: string };

const esquemaLogin = z.object({
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
  senha: z.string().min(1, "Informe a senha."),
});

export async function entrar(_: EstadoForm, dados: FormData): Promise<EstadoForm> {
  const lido = esquemaLogin.safeParse({
    email: dados.get("email"),
    senha: dados.get("senha"),
  });
  if (!lido.success) return { erro: lido.error.issues[0].message };

  const ip = await obterIp();
  if (await tentativaDeLoginExcedeu(ip, lido.data.email)) {
    return { erro: "Muitas tentativas. Aguarde um minuto e tente de novo." };
  }

  try {
    await auth.api.signInEmail({
      body: { email: lido.data.email, password: lido.data.senha },
      headers: await headers(),
    });
  } catch (e) {
    if (e instanceof APIError && e.statusCode === 429) {
      return { erro: "Muitas tentativas. Aguarde um minuto e tente de novo." };
    }
    // Mensagem única para não revelar se o e-mail existe.
    return { erro: "E-mail ou senha incorretos, ou conta desativada." };
  }
  await limparTentativas(ip, lido.data.email);
  redirect("/");
}

/** Leva à página do Google. A senha é digitada lá; o Atlas recebe só a confirmação do e-mail. */
export async function entrarComGoogle(): Promise<EstadoForm> {
  if (!loginGoogleAtivo) return { erro: "O login com Google não está disponível." };
  let url: string | undefined;
  try {
    const r = await auth.api.signInSocial({
      body: {
        provider: PROVEDOR_GOOGLE,
        callbackURL: "/",
        errorCallbackURL: "/login",
        disableRedirect: true,
      },
      headers: await headers(),
    });
    url = r.url;
  } catch (e) {
    if (e instanceof APIError && e.statusCode === 429) {
      return { erro: "Muitas tentativas. Aguarde um minuto e tente de novo." };
    }
  }
  if (!url) return { erro: "Não foi possível falar com o Google. Tente de novo." };
  redirect(url);
}

export async function sair() {
  try {
    await auth.api.signOut({ headers: await headers() });
  } catch {
    // Sessão já encerrada (outra aba, expirada ou removida): o objetivo, sair, já foi cumprido.
  }
  redirect("/login");
}

const esquemaPrimeiroAcesso = z
  .object({
    senhaAtual: z.string().min(1, "Informe a senha temporária."),
    novaSenha: z
      .string()
      .min(TAMANHO_MINIMO_SENHA, `A nova senha precisa ter ao menos ${TAMANHO_MINIMO_SENHA} caracteres.`)
      .max(128),
    confirmacao: z.string(),
    aceite: z.literal("on", { error: "É preciso aceitar o termo para continuar." }),
  })
  .refine((v) => v.novaSenha === v.confirmacao, {
    message: "A confirmação não confere com a nova senha.",
    path: ["confirmacao"],
  })
  .refine((v) => v.novaSenha !== v.senhaAtual, {
    message: "A nova senha precisa ser diferente da temporária.",
    path: ["novaSenha"],
  });

/** Só aceite do termo (quando a senha já foi trocada e o termo mudou de versão). */
const esquemaSoAceite = z.object({
  aceite: z.literal("on", { error: "É preciso aceitar o termo para continuar." }),
});

export async function concluirPrimeiroAcesso(
  _: EstadoForm,
  dados: FormData,
): Promise<EstadoForm> {
  const usuario = await obterUsuario();
  if (!usuario) redirect("/login");

  // Quem tem conta Google pode deixar a senha em branco: entra só pelo Google.
  const semSenhaNova =
    usuario.trocarSenha &&
    usuario.temGoogle &&
    !dados.get("senhaAtual") &&
    !dados.get("novaSenha") &&
    !dados.get("confirmacao");

  if (semSenhaNova) {
    const lido = esquemaSoAceite.safeParse({ aceite: dados.get("aceite") ?? undefined });
    if (!lido.success) return { erro: lido.error.issues[0].message };
    // A senha temporária deixa de valer: troca por um segredo aleatório que ninguém conhece.
    // Para voltar a entrar com senha, a coordenação usa "Redefinir senha".
    const contexto = await auth.$context;
    const hash = await contexto.password.hash(randomBytes(32).toString("base64url"));
    await db.account.updateMany({
      where: { userId: usuario.id, providerId: "credential" },
      data: { password: hash },
    });
  } else if (usuario.trocarSenha) {
    const lido = esquemaPrimeiroAcesso.safeParse({
      senhaAtual: dados.get("senhaAtual"),
      novaSenha: dados.get("novaSenha"),
      confirmacao: dados.get("confirmacao"),
      aceite: dados.get("aceite") ?? undefined,
    });
    if (!lido.success) return { erro: lido.error.issues[0].message };

    try {
      await auth.api.changePassword({
        body: {
          currentPassword: lido.data.senhaAtual,
          newPassword: lido.data.novaSenha,
          revokeOtherSessions: true,
        },
        headers: await headers(),
      });
    } catch {
      return { erro: "A senha temporária não confere." };
    }
  } else {
    const lido = esquemaSoAceite.safeParse({ aceite: dados.get("aceite") ?? undefined });
    if (!lido.success) return { erro: lido.error.issues[0].message };
  }

  await db.$transaction([
    db.user.update({ where: { id: usuario.id }, data: { mustChangePassword: false } }),
    db.termAcceptance.upsert({
      where: { userId_termVersion: { userId: usuario.id, termVersion: TERMO_VERSAO } },
      create: { userId: usuario.id, termVersion: TERMO_VERSAO },
      update: {},
    }),
  ]);
  await registrarAuditoria({
    atorId: usuario.id,
    acao: "primeiro_acesso.concluido",
    entidade: "user",
    entidadeId: usuario.id,
    resumo: { termo: TERMO_VERSAO, ...(semSenhaNova ? { soGoogle: true } : {}) },
  });
  redirect("/");
}
