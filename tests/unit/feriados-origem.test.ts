import { describe, expect, it } from "vitest";
import { origemFeriado } from "@/lib/escala/feriados";

describe("origemFeriado", () => {
  it("datas da lista nacional são nacionais, inclusive as móveis", () => {
    expect(origemFeriado("2026-11-20")).toBe("NACIONAL");
    expect(origemFeriado("2026-04-03")).toBe("NACIONAL"); // Sexta-feira Santa de 2026
    expect(origemFeriado("2026-02-17")).toBe("NACIONAL"); // Carnaval (terça) de 2026
  });
  it("o resto é local (estadual ou municipal)", () => {
    expect(origemFeriado("2026-07-09")).toBe("LOCAL");
    expect(origemFeriado("2027-04-03")).toBe("LOCAL"); // a Sexta-feira Santa muda de data
  });
});
