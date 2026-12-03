import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Trocas são só registro: nenhuma ação do pedido mexe na escala. Este teste lê as ações do servidor
 * e garante que elas só usam as tabelas de troca (e o aviso no sino e a auditoria, por funções próprias).
 */
describe("Trocas não alteram a escala", () => {
  const fonte = readFileSync("src/server/trocas-acoes.ts", "utf8");
  it("as ações usam só as tabelas de troca", () => {
    const tabelas = new Set([...fonte.matchAll(/\bdb\.(\w+)\./g)].map((m) => m[1]));
    expect([...tabelas].sort()).toEqual(["swapRequest"]);
  });
  it("não chamam nada da escala", () => {
    expect(fonte).not.toMatch(/leaveRequest|shift|dailyAssignment|rotation|@\/lib\/escala|escala-acoes/);
  });
});
