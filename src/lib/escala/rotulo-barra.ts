/**
 * Rótulo das barras do quadro de rodízio (tela e PDF): o nome inteiro quando cabe; se não cabe, uma
 * sigla curta; se nem a sigla cabe, nada (o nome e as datas ficam no balão e no leitor de tela).
 * Funções puras, testadas em rotulo-barra.test.ts.
 */

/** "Férias" → "Fér"; nome com duas ou mais palavras → iniciais (até 3); uma palavra → 4 primeiras letras. */
export function siglaDoRotulo(nome: string): string {
  const limpo = nome.trim();
  if (limpo.toLowerCase() === "férias") return "Fér";
  const palavras = limpo.split(/\s+/).filter((p) => p.length > 2);
  if (palavras.length > 1) return palavras.map((p) => p[0]).join("").toUpperCase().slice(0, 3);
  return limpo.slice(0, 4);
}

/** Escolhe o que cabe em `disponivel` (mesma unidade de `medir`). Nunca corta com reticências. */
export function rotuloQueCabe(nome: string, disponivel: number, medir: (texto: string) => number): string {
  if (disponivel <= 0) return "";
  if (medir(nome) <= disponivel) return nome;
  const sigla = siglaDoRotulo(nome);
  return medir(sigla) <= disponivel ? sigla : "";
}
