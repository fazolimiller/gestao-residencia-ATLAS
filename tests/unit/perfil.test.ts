import { describe, expect, it } from "vitest";
import {
  dadosDoTokenGoogle,
  fotoGoogleValida,
  formatarTelefone,
  linkWhatsApp,
  mascararTelefone,
  normalizarTelefone,
} from "@/lib/perfil";

describe("telefone", () => {
  it("aceita celular e fixo com DDD, com ou sem máscara e +55", () => {
    expect(normalizarTelefone("(11) 91234-5678")).toBe("11912345678");
    expect(normalizarTelefone("+55 11 91234-5678")).toBe("11912345678");
    expect(normalizarTelefone("11 3123 4567")).toBe("1131234567");
  });

  it("recusa número sem DDD, curto demais ou celular que não começa com 9", () => {
    expect(normalizarTelefone("91234-5678")).toBeNull();
    expect(normalizarTelefone("123")).toBeNull();
    expect(normalizarTelefone("11812345678")).toBeNull();
    expect(normalizarTelefone("01912345678")).toBeNull();
  });

  it("formata e mascara enquanto digita", () => {
    expect(formatarTelefone("11912345678")).toBe("(11) 91234-5678");
    expect(formatarTelefone("1131234567")).toBe("(11) 3123-4567");
    expect(mascararTelefone("119")).toBe("(11) 9");
    expect(mascararTelefone("11912345678")).toBe("(11) 91234-5678");
    expect(mascararTelefone("")).toBe("");
  });

  it("WhatsApp só para celular", () => {
    expect(linkWhatsApp("11912345678")).toBe("https://wa.me/5511912345678");
    expect(linkWhatsApp("1131234567")).toBeNull();
    expect(linkWhatsApp(null)).toBeNull();
  });
});

describe("foto do Google", () => {
  const token = (dados: object) =>
    `cabecalho.${Buffer.from(JSON.stringify(dados)).toString("base64url")}.assinatura`;

  it("lê o id da conta e a foto do id_token do Google", () => {
    expect(dadosDoTokenGoogle(token({ sub: "123", picture: "https://lh3.googleusercontent.com/a/abc=s96-c" }))).toEqual({
      sub: "123",
      foto: "https://lh3.googleusercontent.com/a/abc=s96-c",
    });
  });

  it("ignora token inválido e foto fora do Google ou sem HTTPS", () => {
    expect(dadosDoTokenGoogle("nao-e-token")).toBeNull();
    expect(dadosDoTokenGoogle(null)).toBeNull();
    expect(dadosDoTokenGoogle(token({ picture: "https://lh3.googleusercontent.com/a" }))).toBeNull();
    expect(dadosDoTokenGoogle(token({ sub: "1", picture: "https://exemplo.com/foto.png" }))).toEqual({ sub: "1", foto: null });
    expect(fotoGoogleValida("http://lh3.googleusercontent.com/a/abc")).toBe(false);
    expect(fotoGoogleValida("https://googleusercontent.com.exemplo.com/a")).toBe(false);
  });
});
