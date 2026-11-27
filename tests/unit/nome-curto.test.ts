import { describe, expect, it } from "vitest";
import { nomeCurto } from "@/lib/nome-curto";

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
