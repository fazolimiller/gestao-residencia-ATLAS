import { describe, expect, it } from "vitest";
import {
  ehTipoAvisoAutomatico,
  faixaDoPrazo,
  faixaDoPrazoGestao,
  LIMITES_AVISO_AUTOMATICO,
  resumoAndamento,
  TEXTOS_PADRAO_AVISO_AUTOMATICO,
  validarAvisoAutomatico,
} from "@/lib/avisos-automaticos";

describe("validarAvisoAutomatico", () => {
  it("aceita e limpa os textos", () => {
    expect(validarAvisoAutomatico({ titulo: "  Feedback aberto ", texto: " Responda. ", botao: " Responder " })).toEqual({
      ok: { titulo: "Feedback aberto", texto: "Responda.", botao: "Responder" },
    });
  });

  it("os textos padrão são válidos", () => {
    for (const textos of Object.values(TEXTOS_PADRAO_AVISO_AUTOMATICO)) {
      expect(validarAvisoAutomatico(textos)).toEqual({ ok: textos });
    }
  });

  it("recusa título, texto ou botão vazios ou longos demais", () => {
    const base = { titulo: "Avaliação aberta", texto: "Avalie.", botao: "Avaliar" };
    expect(validarAvisoAutomatico({ ...base, titulo: "ab" })).toHaveProperty("erro");
    expect(validarAvisoAutomatico({ ...base, titulo: "x".repeat(LIMITES_AVISO_AUTOMATICO.titulo.max + 1) })).toHaveProperty("erro");
    expect(validarAvisoAutomatico({ ...base, texto: "   " })).toHaveProperty("erro");
    expect(validarAvisoAutomatico({ ...base, texto: "x".repeat(LIMITES_AVISO_AUTOMATICO.texto.max + 1) })).toHaveProperty("erro");
    expect(validarAvisoAutomatico({ ...base, botao: "a" })).toHaveProperty("erro");
    expect(validarAvisoAutomatico({ ...base, botao: "x".repeat(LIMITES_AVISO_AUTOMATICO.botao.max + 1) })).toHaveProperty("erro");
  });
});

describe("ehTipoAvisoAutomatico", () => {
  it("só Avaliação e Feedback", () => {
    expect(ehTipoAvisoAutomatico("EVALUATION")).toBe(true);
    expect(ehTipoAvisoAutomatico("FEEDBACK")).toBe(true);
    expect(ehTipoAvisoAutomatico("OUTRO")).toBe(false);
    expect(ehTipoAvisoAutomatico(undefined)).toBe(false);
  });
});

describe("faixaDoPrazo", () => {
  it("em dia: prazo e quantos faltam", () => {
    expect(faixaDoPrazo({ tipo: "EVALUATION", prazo: "2026-12-20", faltam: 6 }, "2026-12-04")).toEqual({
      vencido: false,
      texto: "Até 20/12/2026 · faltam 6 residentes para você avaliar",
    });
    expect(faixaDoPrazo({ tipo: "FEEDBACK", prazo: "2026-12-20", faltam: 1 }, "2026-12-04")).toEqual({
      vencido: false,
      texto: "Até 20/12/2026 · falta 1 pessoa do staff",
    });
  });

  it("o próprio dia do prazo ainda está em dia; o dia seguinte já venceu", () => {
    expect(faixaDoPrazo({ tipo: "EVALUATION", prazo: "2026-12-20", faltam: 2 }, "2026-12-20").vencido).toBe(false);
    expect(faixaDoPrazo({ tipo: "EVALUATION", prazo: "2026-12-20", faltam: 4 }, "2026-12-21")).toEqual({
      vencido: true,
      texto: "Prazo vencido em 20/12/2026 · ainda faltam 4 residentes",
    });
  });

  it("gestão: só o prazo", () => {
    expect(faixaDoPrazoGestao("2026-12-20", "2026-12-04")).toEqual({ vencido: false, texto: "Até 20/12/2026" });
    expect(faixaDoPrazoGestao("2026-12-20", "2026-12-21")).toEqual({ vencido: true, texto: "Prazo vencido em 20/12/2026" });
  });
});

describe("resumoAndamento", () => {
  it("conta quem já terminou", () => {
    expect(resumoAndamento("EVALUATION", 9, 14)).toBe("9 de 14 avaliadores já terminaram");
    expect(resumoAndamento("EVALUATION", 1, 1)).toBe("1 de 1 avaliador já terminou");
    expect(resumoAndamento("FEEDBACK", 11, 18)).toBe("11 de 18 residentes já responderam");
  });
});
