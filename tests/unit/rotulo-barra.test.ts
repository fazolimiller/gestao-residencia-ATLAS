import { describe, expect, it } from "vitest";
import { rotuloQueCabe, siglaDoRotulo } from "@/lib/escala/rotulo-barra";

const medir = (t: string) => t.length * 6;

describe("siglaDoRotulo", () => {
  it("usa Fér para férias, iniciais para nomes compostos e 4 letras para uma palavra", () => {
    expect(siglaDoRotulo("Férias")).toBe("Fér");
    expect(siglaDoRotulo("Hospital Conveniado Norte")).toBe("HCN");
    expect(siglaDoRotulo("Hospital de Clínicas")).toBe("HC");
    expect(siglaDoRotulo("Transplante")).toBe("Tran");
    expect(siglaDoRotulo("UTI")).toBe("UTI");
  });
});

describe("rotuloQueCabe", () => {
  it("mostra o nome inteiro quando cabe", () => {
    expect(rotuloQueCabe("Endoscopia", 60, medir)).toBe("Endoscopia");
  });
  it("troca pela sigla quando o nome não cabe, sem reticências", () => {
    expect(rotuloQueCabe("Férias", 30, medir)).toBe("Fér");
    expect(rotuloQueCabe("Hospital Conveniado Norte", 40, medir)).toBe("HCN");
  });
  it("fica vazio quando nem a sigla cabe", () => {
    expect(rotuloQueCabe("Transplante", 10, medir)).toBe("");
    expect(rotuloQueCabe("Férias", 0, medir)).toBe("");
  });
});
