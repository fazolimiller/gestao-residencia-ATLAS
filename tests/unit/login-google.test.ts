import { describe, expect, it } from "vitest";
import { credenciaisGoogle, mensagemErroGoogle, semTokens } from "@/lib/auth/google";

describe("login com Google", () => {
  it("só liga com ID e chave secreta definidos", () => {
    expect(credenciaisGoogle({})).toBeNull();
    expect(credenciaisGoogle({ GOOGLE_CLIENT_ID: "id" })).toBeNull();
    expect(credenciaisGoogle({ GOOGLE_CLIENT_ID: " ", GOOGLE_CLIENT_SECRET: "x" })).toBeNull();
    expect(credenciaisGoogle({ GOOGLE_CLIENT_ID: " id ", GOOGLE_CLIENT_SECRET: "chave" })).toEqual({
      clientId: "id",
      clientSecret: "chave",
    });
  });

  it("e-mail não cadastrado e conta desativada recebem a mesma mensagem", () => {
    const naoCadastrado = mensagemErroGoogle("signup_disabled");
    expect(naoCadastrado).toMatch(/cadastrado pela coordenação/);
    expect(mensagemErroGoogle("unable_to_create_session")).toBe(naoCadastrado);
    expect(mensagemErroGoogle("account_not_linked")).toBe(naoCadastrado);
  });

  it("trata cancelamento, erro desconhecido e ausência de erro", () => {
    expect(mensagemErroGoogle("access_denied")).toMatch(/cancelado/);
    expect(mensagemErroGoogle("qualquer_coisa")).toMatch(/Tente de novo/);
    expect(mensagemErroGoogle(undefined)).toBeUndefined();
    expect(mensagemErroGoogle("")).toBeUndefined();
  });

  it("não guarda tokens do Google", () => {
    const conta = semTokens({ providerId: "google", accountId: "123", accessToken: "a", refreshToken: "r", idToken: "i" });
    expect(conta).toMatchObject({ providerId: "google", accountId: "123", accessToken: null, refreshToken: null, idToken: null });
  });
});
