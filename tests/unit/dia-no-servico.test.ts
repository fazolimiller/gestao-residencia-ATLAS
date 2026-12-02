import { describe, expect, it } from "vitest";
import { lerDiaNoServico, podeIrPara } from "@/lib/dia-no-servico";

const HOJE = "2026-12-02";

describe("lerDiaNoServico", () => {
  it("aceita datas válidas dentro do limite", () => {
    expect(lerDiaNoServico("2026-12-05", HOJE)).toBe("2026-12-05");
    expect(lerDiaNoServico("2026-10-03", HOJE)).toBe("2026-10-03"); // 60 dias antes
  });

  it("volta para hoje sem parâmetro, com data inválida ou fora do limite", () => {
    expect(lerDiaNoServico(undefined, HOJE)).toBe(HOJE);
    expect(lerDiaNoServico(["2026-12-05"], HOJE)).toBe(HOJE);
    expect(lerDiaNoServico("05/12/2026", HOJE)).toBe(HOJE);
    expect(lerDiaNoServico("2026-02-30", HOJE)).toBe(HOJE);
    expect(lerDiaNoServico("2026-10-02", HOJE)).toBe(HOJE); // 61 dias antes
    expect(lerDiaNoServico("2027-02-01", HOJE)).toBe(HOJE); // 61 dias depois
  });
});

describe("podeIrPara", () => {
  it("bloqueia a seta que passaria do limite", () => {
    expect(podeIrPara(HOJE, HOJE, 1)).toBe(true);
    expect(podeIrPara("2027-01-31", HOJE, 1)).toBe(false);
    expect(podeIrPara("2027-01-31", HOJE, -1)).toBe(true);
    expect(podeIrPara("2026-10-03", HOJE, -1)).toBe(false);
  });
});
