import { describe, expect, it } from "vitest";
import { iniciais, nomeCurto, nomeParaPdf } from "@/lib/nome-curto";

describe("nomeCurto", () => {
  it("abrevia o sobrenome", () => {
    expect(nomeCurto("Ana Maria Ribeiro")).toBe("Ana R.");
  });
  it("mantém nome de uma palavra", () => {
    expect(nomeCurto("Ana")).toBe("Ana");
  });
  it("nomes fictícios numerados mantêm o número", () => {
    expect(nomeCurto("Residente R1 3")).toBe("Residente 3");
  });
});

describe("iniciais", () => {
  it("duas primeiras palavras, ignorando o ano e números", () => {
    expect(iniciais("Ana Maria Ribeiro")).toBe("AM");
    expect(iniciais("Residente R2 1")).toBe("R");
    expect(iniciais("  Carlos  ")).toBe("C");
  });
});

describe("nomeParaPdf", () => {
  it("deixa o primeiro nome e a inicial do primeiro sobrenome", () => {
    expect(nomeParaPdf("Joao Silva")).toBe("Joao S.");
    expect(nomeParaPdf("João Silva Santos")).toBe("João S.");
    expect(nomeParaPdf("  Ana   Ribeiro  ")).toBe("Ana R.");
  });
  it("pula partículas como de, da e dos", () => {
    expect(nomeParaPdf("Ana de Souza Lima")).toBe("Ana S.");
    expect(nomeParaPdf("Pedro dos Santos")).toBe("Pedro S.");
  });
  it("mantém nome único e os nomes fictícios numerados", () => {
    expect(nomeParaPdf("Ana")).toBe("Ana");
    expect(nomeParaPdf("Residente R1 3")).toBe("Residente R1 3");
  });
});

describe("matrizes de escala", () => {
  it("o nome curto mantém o número da vaga", () => {
    expect(nomeParaPdf("Matriz 2027 (1)")).toBe("Matriz (1)");
    expect(nomeParaPdf("Matriz 2028 (12)")).toBe("Matriz (12)");
    expect(nomeCurto("Matriz 2027 (3)")).toBe("Matriz (3)");
  });
  it("nome de pessoa parecido não vira matriz", () => {
    expect(nomeParaPdf("Matriz Souza")).toBe("Matriz S.");
  });
});
