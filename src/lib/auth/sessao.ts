import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { PROVEDOR_GOOGLE } from "@/lib/auth/google";
import { db } from "@/lib/db";
import { TERMO_VERSAO } from "@/lib/termo";
import { fotoGoogleValida } from "@/lib/perfil";
import { CABECALHO_CAMINHO, ehPerfil, podeFazer, rotaPermitidaAoEgresso, type Acao, type Perfil } from "@/lib/rbac/permissoes";

export type UsuarioSessao = {
  id: string;
  nome: string;
  email: string;
  perfil: Perfil;
  trocarSenha: boolean;
  termoAceito: boolean;
  /** Tem conta Google vinculada (pode entrar sem senha do Atlas). */
  temGoogle: boolean;
  /** Foto do perfil Google (atualizada a cada login pelo Google). */
  foto: string | null;
};

/** Lê a sessão no servidor e confere no banco (perfil e ativo nunca vêm do cliente). */
export const obterUsuario = cache(async (): Promise<UsuarioSessao | null> => {
  const sessao = await auth.api.getSession({ headers: await headers() });
  if (!sessao) return null;

  const usuario = await db.user.findUnique({
    where: { id: sessao.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      role: true,
      active: true,
      mustChangePassword: true,
      termAcceptances: { where: { termVersion: TERMO_VERSAO }, select: { id: true } },
      accounts: { where: { providerId: PROVEDOR_GOOGLE }, select: { id: true } },
    },
  });
  if (!usuario || !usuario.active || !ehPerfil(usuario.role)) return null;

  return {
    id: usuario.id,
    nome: usuario.name,
    email: usuario.email,
    perfil: usuario.role,
    trocarSenha: usuario.mustChangePassword,
    termoAceito: usuario.termAcceptances.length > 0,
    temGoogle: usuario.accounts.length > 0,
    foto: fotoGoogleValida(usuario.image) ? usuario.image : null,
  };
});

/** Exige usuário logado e com primeiro acesso concluído. */
export async function exigirUsuario(): Promise<UsuarioSessao> {
  const usuario = await obterUsuario();
  if (!usuario) redirect("/login");
  if (usuario.trocarSenha || !usuario.termoAceito) redirect("/primeiro-acesso");
  if (usuario.perfil === "GRADUATE") {
    // Egresso: só as páginas de consulta do próprio histórico.
    const caminho = (await headers()).get(CABECALHO_CAMINHO);
    if (caminho && !rotaPermitidaAoEgresso(caminho)) redirect("/");
  }
  return usuario;
}

/** Exige permissão para a ação; sem ela, redireciona ao início. */
export async function exigirPermissao(acao: Acao): Promise<UsuarioSessao> {
  const usuario = await exigirUsuario();
  if (!podeFazer(usuario.perfil, acao)) redirect("/?acesso=negado");
  return usuario;
}
