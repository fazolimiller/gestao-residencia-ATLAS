/**
 * Regras do login com Google (funções puras, testadas em google.test.ts).
 *
 * O Google só autentica: a conta precisa ter sido criada antes pela coordenação com o mesmo
 * e-mail (sem cadastro pelo Google). A senha da pessoa fica com o Google; o Atlas nunca a vê.
 */

export const PROVEDOR_GOOGLE = "google";

type Ambiente = Record<string, string | undefined>;

/** Credenciais do Google lidas do ambiente; `null` quando o login com Google está desligado. */
export function credenciaisGoogle(env: Ambiente): { clientId: string; clientSecret: string } | null {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

/**
 * Mensagem da tela de login para o código de erro que o Better Auth devolve em `?error=`.
 * Não revela se o e-mail existe no sistema.
 */
export function mensagemErroGoogle(codigo: string | undefined | null): string | undefined {
  if (!codigo) return undefined;
  switch (codigo) {
    case "access_denied":
      return "O acesso pelo Google foi cancelado.";
    case "signup_disabled":
    case "account_not_linked":
    case "email_not_verified":
    case "email_not_found":
    case "unable_to_create_session":
      return "Não foi possível entrar com esta conta Google. Use o e-mail cadastrado pela coordenação ou peça à coordenação para conferir o seu cadastro.";
    case "account_already_linked_to_different_user":
      return "Esta conta Google já está vinculada a outro usuário. Fale com a coordenação.";
    default:
      return "Não foi possível entrar com o Google. Tente de novo ou entre com e-mail e senha.";
  }
}

/** Campos de token que não guardamos: o Atlas só usa o Google para autenticar. */
export function semTokens<T extends Record<string, unknown>>(conta: T): T {
  return {
    ...conta,
    accessToken: null,
    refreshToken: null,
    idToken: null,
    accessTokenExpiresAt: null,
    refreshTokenExpiresAt: null,
  };
}
