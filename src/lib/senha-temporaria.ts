import { randomInt } from "node:crypto";

// Sem caracteres ambíguos (0/O, 1/l/I) para facilitar a digitação.
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

export function gerarSenhaTemporaria(tamanho = 14): string {
  let senha = "";
  for (let i = 0; i < tamanho; i++) {
    senha += ALFABETO[randomInt(ALFABETO.length)];
  }
  return senha;
}
