import { describe, expect, it } from "vitest";
import { iniciais, nomeCurto } from "@/lib/nome-curto";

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
