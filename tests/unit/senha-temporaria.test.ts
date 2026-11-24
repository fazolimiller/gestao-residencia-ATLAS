import { describe, expect, it } from "vitest";
import { gerarSenhaTemporaria } from "@/lib/senha-temporaria";

describe("gerarSenhaTemporaria", () => {
  it("gera o tamanho pedido sem caracteres ambíguos", () => {
    const senha = gerarSenhaTemporaria(14);
    expect(senha).toHaveLength(14);
    expect(senha).not.toMatch(/[01OIl]/);
  });

  it("gera senhas diferentes a cada chamada", () => {
    expect(gerarSenhaTemporaria()).not.toBe(gerarSenhaTemporaria());
  });
});
