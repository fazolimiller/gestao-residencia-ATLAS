"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { APIError } from "better-auth/api";
import { auth, TAMANHO_MINIMO_SENHA } from "@/lib/auth/auth";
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

  if (usuario.trocarSenha) {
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
    resumo: { termo: TERMO_VERSAO },
  });
  redirect("/");
}
