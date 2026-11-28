import { describe, expect, it } from "vitest";
import { ipDoCliente } from "@/lib/ip-cliente";

describe("ipDoCliente", () => {
  it("sem cabeçalho, não há IP", () => {
    expect(ipDoCliente(null)).toBeUndefined();
    expect(ipDoCliente("")).toBeUndefined();
    expect(ipDoCliente(" , ")).toBeUndefined();
  });

  it("com um proxy (Cloud Run), usa a última entrada", () => {
    expect(ipDoCliente("203.0.113.7")).toBe("203.0.113.7");
    expect(ipDoCliente("203.0.113.7, 198.51.100.2")).toBe("198.51.100.2");
  });

  it("ignora o que o cliente inventou no começo da lista", () => {
    expect(ipDoCliente("1.1.1.1, 2.2.2.2, 198.51.100.2")).toBe("198.51.100.2");
  });

  it("com dois proxies, usa a penúltima entrada", () => {
    expect(ipDoCliente("1.1.1.1, 198.51.100.2, 35.191.0.1", 2)).toBe("198.51.100.2");
  });

  it("lista mais curta que o número de proxies usa a primeira entrada", () => {
    expect(ipDoCliente("198.51.100.2", 3)).toBe("198.51.100.2");
  });

  it("número de proxies inválido vale 1", () => {
    expect(ipDoCliente("1.1.1.1, 198.51.100.2", 0)).toBe("198.51.100.2");
    expect(ipDoCliente("1.1.1.1, 198.51.100.2", Number.NaN)).toBe("198.51.100.2");
  });
});
