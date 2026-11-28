import { describe, expect, it } from "vitest";
import { lerArgumentos, validarPedido } from "@/lib/coordenador-cli";

describe("comando criar-coordenador", () => {
  it("lê nome, e-mail e opções", () => {
    expect(lerArgumentos(["--nome", "Ana Lima", "--email", "ana@exemplo.test", "--google"])).toEqual({
      nome: "Ana Lima",
      email: "ana@exemplo.test",
      google: true,
      redefinir: false,
      ajuda: false,
    });
    // Opção sem valor não engole a próxima opção.
    expect(lerArgumentos(["--nome", "--email", "x@y.test"]).nome).toBeUndefined();
  });

  it("cria com senha por padrão e normaliza nome e e-mail", () => {
    expect(validarPedido({ nome: "  Ana   Lima ", email: " ANA@Exemplo.TEST ", google: false, redefinir: false })).toEqual({
      ok: true,
      pedido: { modo: "criar", nome: "Ana Lima", email: "ana@exemplo.test", acesso: "senha" },
    });
    expect(validarPedido({ nome: "Ana Lima", email: "ana@exemplo.test", google: true, redefinir: false })).toMatchObject({
      ok: true,
      pedido: { acesso: "google" },
    });
  });

  it("recusa e-mail inválido, nome curto e opções conflitantes", () => {
    expect(validarPedido({ nome: "Ana Lima", email: "ana", google: false, redefinir: false }).ok).toBe(false);
    expect(validarPedido({ nome: "An", email: "ana@exemplo.test", google: false, redefinir: false }).ok).toBe(false);
    expect(validarPedido({ email: "ana@exemplo.test", google: true, redefinir: true }).ok).toBe(false);
  });

  it("redefinir senha só precisa do e-mail", () => {
    expect(validarPedido({ email: "ana@exemplo.test", google: false, redefinir: true })).toEqual({
      ok: true,
      pedido: { modo: "redefinir", email: "ana@exemplo.test" },
    });
  });
});
