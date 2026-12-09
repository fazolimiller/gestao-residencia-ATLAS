import { describe, expect, it } from "vitest";
import { ciclosParaMatrizes, emailDaMatriz, nomeDaMatriz, numeroDaMatriz, proximosNumeros } from "@/lib/matrizes";

describe("matrizes de escala", () => {
  it("nome e número da matriz", () => {
    expect(nomeDaMatriz(2027, 3)).toBe("Matriz 2027 (3)");
    expect(numeroDaMatriz("Matriz 2027 (3)", 2027)).toBe(3);
    expect(numeroDaMatriz("Matriz 2027 (3)", 2028)).toBeNull();
    expect(numeroDaMatriz("Ana Souza", 2027)).toBeNull();
  });

  it("as novas matrizes continuam a numeração do ciclo", () => {
    expect(proximosNumeros([], 2027, 6)).toEqual([1, 2, 3, 4, 5, 6]);
    // A (1) já virou a conta de um R1; as que restam seguem, e as novas vêm depois da maior.
    expect(proximosNumeros(["Matriz 2027 (2)", "Matriz 2027 (6)", "Matriz 2028 (9)"], 2027, 2)).toEqual([7, 8]);
  });

  it("anos de entrada: o de hoje e os dois seguintes", () => {
    expect(ciclosParaMatrizes(2026)).toEqual([2026, 2027, 2028]);
  });

  it("e-mail interno que não serve para entrar", () => {
    expect(emailDaMatriz("abc")).toBe("matriz-abc@matriz.invalid");
  });
});
