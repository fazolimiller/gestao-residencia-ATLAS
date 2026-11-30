/**
 * Regras do perfil da pessoa (funções puras, testadas em perfil.test.ts): telefones brasileiros,
 * link do WhatsApp e a foto que vem do Google.
 */

/**
 * Telefone com DDD, só os dígitos (10 dígitos para fixo, 11 para celular). Aceita o número com
 * máscara, espaços e o +55 na frente. Devolve `null` se não for um telefone válido.
 */
export function normalizarTelefone(texto: string): string | null {
  let d = texto.replace(/\D/g, "");
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return null;
  if (d.startsWith("0") || d[2] === "0") return null; // DDD e número não começam com 0
  if (d.length === 11 && d[2] !== "9") return null; // celular começa com 9
  return d;
}

/** "(11) 91234-5678" ou "(11) 3123-4567". */
export function formatarTelefone(digitos: string): string {
  const ddd = digitos.slice(0, 2);
  const resto = digitos.slice(2);
  const corte = resto.length === 9 ? 5 : 4;
  return `(${ddd}) ${resto.slice(0, corte)}-${resto.slice(corte)}`;
}

/** Máscara enquanto a pessoa digita. */
export function mascararTelefone(digitado: string): string {
  const d = digitado.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  const resto = d.slice(2);
  const corte = d.length === 11 ? 5 : 4;
  return resto.length <= corte ? `(${d.slice(0, 2)}) ${resto}` : `(${d.slice(0, 2)}) ${resto.slice(0, corte)}-${resto.slice(corte)}`;
}

/** Link para conversar no WhatsApp (só celular, que começa com 9). */
export function linkWhatsApp(digitos: string | null): string | null {
  if (!digitos || digitos.length !== 11) return null;
  return `https://wa.me/55${digitos}`;
}

/** Endereços de foto aceitos: só as fotos de perfil do Google, por HTTPS. */
export function fotoGoogleValida(url: unknown): url is string {
  if (typeof url !== "string") return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && /(^|\.)googleusercontent\.com$/.test(u.hostname);
  } catch {
    return false;
  }
}

/**
 * Dados do id_token que o próprio Google devolveu ao Atlas no login: `sub` (o id da conta Google,
 * que é o `accountId` da conta vinculada) e a foto (`picture`). O token já foi conferido pelo
 * Better Auth; aqui só lemos a parte de dados.
 */
export function dadosDoTokenGoogle(idToken: unknown): { sub: string; foto: string | null } | null {
  if (typeof idToken !== "string") return null;
  const partes = idToken.split(".");
  if (partes.length !== 3) return null;
  try {
    const dados = JSON.parse(Buffer.from(partes[1], "base64url").toString("utf8")) as { sub?: unknown; picture?: unknown };
    if (typeof dados.sub !== "string" || !dados.sub) return null;
    return { sub: dados.sub, foto: fotoGoogleValida(dados.picture) ? dados.picture : null };
  } catch {
    return null;
  }
}
