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

/** Estados (UF) para o CRM. */
export const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
  "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

export function ufValida(uf: string): boolean {
  return (UFS as readonly string[]).includes(uf);
}

/** CPF só com os dígitos, conferindo os dois dígitos verificadores. `null` se for inválido. */
export function normalizarCpf(texto: string): string | null {
  const d = texto.replace(/\D/g, "");
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return null;
  const digito = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(9) === Number(d[9]) && digito(10) === Number(d[10]) ? d : null;
}

/** "123.456.789-09". */
export function formatarCpf(digitos: string): string {
  return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9, 11)}`;
}

/** Máscara do CPF enquanto a pessoa digita. */
export function mascararCpf(digitado: string): string {
  const d = digitado.replace(/\D/g, "").slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
}

/** Número do CRM: só dígitos, de 1 a 8. `null` se for inválido. */
export function normalizarCrm(texto: string): string | null {
  const d = texto.replace(/\D/g, "").replace(/^0+/, "");
  return d.length >= 1 && d.length <= 8 ? d : null;
}

/** RG: o formato muda de estado para estado; aceita letras, números, ponto, hífen e barra. */
export function normalizarRg(texto: string): string | null {
  const v = texto.trim().toUpperCase().replace(/\s+/g, " ");
  return v.length >= 4 && v.length <= 20 && /^[0-9A-Z.\-/ ]+$/.test(v) ? v : null;
}

/** Data de nascimento plausível (aaaa-mm-dd): entre 16 e 100 anos antes de `hoje`. */
export function nascimentoValido(iso: string, hoje: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const ano = Number(iso.slice(0, 4));
  const anoHoje = Number(hoje.slice(0, 4));
  return iso < hoje && anoHoje - ano >= 16 && anoHoje - ano <= 100;
}
