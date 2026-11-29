import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Checagem otimista: sem cookie de sessão, manda para o login.
 * A validação real (sessão, perfil e permissão) é feita no servidor em cada página e ação.
 *
 * Ações do servidor (formulários e botões) chegam como POST com o cabeçalho `next-action` e NÃO podem ser
 * redirecionadas aqui: o redirecionamento reenviaria o POST ao /login e quebraria a ação (era o que
 * mostrava "Algo deu errado" ao apertar Sair numa página antiga). Elas passam, e cada ação confere a
 * sessão por conta própria e redireciona ao login quando for o caso.
 */
export function proxy(request: NextRequest) {
  if (request.headers.has("next-action") || (request.method !== "GET" && request.method !== "HEAD")) {
    return NextResponse.next();
  }
  if (!getSessionCookie(request)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!login|privacidade|api/auth|_next/static|_next/image|marca|favicon|apple-touch-icon|icon-|site\\.webmanifest).*)",
  ],
};
