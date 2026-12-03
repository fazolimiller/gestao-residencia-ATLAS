import { describe, expect, it } from "vitest";
import {
  LIMITES_TROCA,
  pedidoEmAberto,
  podeVerTroca,
  ROTULO_SITUACAO_TROCA,
  validarPedidoTroca,
  validarRespostaTroca,
} from "@/lib/trocas/regras";

describe("pedido de troca", () => {
  it("aceita texto livre e tira os espaços das pontas", () => {
    expect(validarPedidoTroca("  Trocar o noturno de 12/12 com o de 19/12.  ")).toEqual({
      ok: "Trocar o noturno de 12/12 com o de 19/12.",
    });
  });

  it("recusa texto vazio ou curto demais", () => {
    expect(validarPedidoTroca("   ")).toHaveProperty("erro");
    expect(validarPedidoTroca("oi")).toHaveProperty("erro");
  });

  it("recusa texto acima do limite", () => {
    expect(validarPedidoTroca("a".repeat(LIMITES_TROCA.texto.max))).toHaveProperty("ok");
    expect(validarPedidoTroca("a".repeat(LIMITES_TROCA.texto.max + 1))).toHaveProperty("erro");
  });
});

describe("resposta da coordenação", () => {
  it("exige o resultado (atendido ou negado) e o texto", () => {
    expect(validarRespostaTroca({ resultado: "GRANTED", resposta: " Feito na escala. " })).toEqual({
      ok: { resultado: "GRANTED", resposta: "Feito na escala." },
    });
    expect(validarRespostaTroca({ resultado: "DENIED", resposta: "Sem cobertura no dia." })).toHaveProperty("ok");
    expect(validarRespostaTroca({ resultado: "", resposta: "Feito." })).toHaveProperty("erro");
    expect(validarRespostaTroca({ resultado: "PENDING", resposta: "Feito." })).toHaveProperty("erro");
    expect(validarRespostaTroca({ resultado: "CANCELLED", resposta: "Feito." })).toHaveProperty("erro");
    expect(validarRespostaTroca({ resultado: "GRANTED", resposta: "  " })).toHaveProperty("erro");
    expect(validarRespostaTroca({ resultado: "GRANTED", resposta: "a".repeat(LIMITES_TROCA.resposta.max + 1) })).toHaveProperty("erro");
  });
});

describe("ciclo do pedido", () => {
  it("só o pedido que aguarda resposta pode ser respondido, cancelado ou excluído", () => {
    expect(pedidoEmAberto("PENDING")).toBe(true);
    for (const s of ["GRANTED", "DENIED", "CANCELLED"] as const) expect(pedidoEmAberto(s)).toBe(false);
  });

  it("tem rótulo em português para cada situação", () => {
    expect(ROTULO_SITUACAO_TROCA).toEqual({
      PENDING: "Aguardando resposta",
      GRANTED: "Atendido",
      DENIED: "Negado",
      CANCELLED: "Cancelado",
    });
  });
});

describe("quem vê o pedido", () => {
  const pedido = { residentId: "r1" };
  it("quem pediu vê; outro residente não", () => {
    expect(podeVerTroca({ id: "r1", veTodos: false }, pedido)).toBe(true);
    expect(podeVerTroca({ id: "r2", veTodos: false }, pedido)).toBe(false);
  });
  it("coordenação e preceptores (veTodos) veem todos", () => {
    expect(podeVerTroca({ id: "c1", veTodos: true }, pedido)).toBe(true);
  });
});
