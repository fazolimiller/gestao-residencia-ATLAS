/**
 * Regras do comando `npm run criar-coordenador` (funções puras, testadas em coordenador-cli.test.ts).
 * O comando cria a primeira conta da coordenação num banco vazio (produção) ou recupera o acesso
 * de um coordenador, já que o sistema não envia e-mail de recuperação de senha.
 */

export type PedidoCoordenador =
  | { modo: "criar"; nome: string; email: string; acesso: "google" | "senha" }
  | { modo: "redefinir"; email: string };

export const AJUDA_COORDENADOR = `Uso:
  npm run criar-coordenador -- --nome "Nome Completo" --email pessoa@exemplo.com [--google]
  npm run criar-coordenador -- --redefinir-senha --email pessoa@exemplo.com

  --google            conta "Só Google": sem senha no Atlas (exige o login com Google configurado)
  --redefinir-senha   gera uma nova senha temporária para um coordenador que perdeu o acesso
Sem --nome e --email, o comando pergunta no terminal.`;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Lê os argumentos da linha de comando. Valores ausentes ficam `undefined` para o comando perguntar. */
export function lerArgumentos(args: string[]): {
  nome?: string;
  email?: string;
  google: boolean;
  redefinir: boolean;
  ajuda: boolean;
} {
  const valor = (nome: string) => {
    const i = args.indexOf(nome);
    const v = i >= 0 ? args[i + 1] : undefined;
    return v && !v.startsWith("--") ? v : undefined;
  };
  return {
    nome: valor("--nome"),
    email: valor("--email"),
    google: args.includes("--google"),
    redefinir: args.includes("--redefinir-senha"),
    ajuda: args.includes("--ajuda") || args.includes("--help"),
  };
}

/** Valida e normaliza o pedido. Devolve a mensagem de erro em português quando algo falta. */
export function validarPedido(entrada: {
  nome?: string;
  email?: string;
  google: boolean;
  redefinir: boolean;
}): { ok: true; pedido: PedidoCoordenador } | { ok: false; erro: string } {
  const email = entrada.email?.trim().toLowerCase() ?? "";
  if (!EMAIL.test(email)) return { ok: false, erro: "Informe um e-mail válido." };
  if (entrada.redefinir) {
    if (entrada.google) return { ok: false, erro: "Use --google ou --redefinir-senha, não os dois." };
    return { ok: true, pedido: { modo: "redefinir", email } };
  }
  const nome = entrada.nome?.trim().replace(/\s+/g, " ") ?? "";
  if (nome.length < 3 || nome.length > 120) return { ok: false, erro: "Informe o nome completo (de 3 a 120 caracteres)." };
  return { ok: true, pedido: { modo: "criar", nome, email, acesso: entrada.google ? "google" : "senha" } };
}
