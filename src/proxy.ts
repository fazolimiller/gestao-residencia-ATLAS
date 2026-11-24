import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Checagem otimista: sem cookie de sessão, manda para o login.
 * A validação real (sessão, perfil e permissão) é feita no servidor em cada página e ação.
 */
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!login|api/auth|_next/static|_next/image|marca|favicon|apple-touch-icon|icon-|site\\.webmanifest).*)",
  ],
};
