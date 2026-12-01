import { expect, test } from "@playwright/test";
import { entrarComoAdmin, irPara } from "./ajudantes";

test("regras de folga: o contador traduz o dia, o simulador acompanha, salvar vai para o histórico", async ({ page }) => {
  await entrarComoAdmin(page);
  await irPara(page, "/escalas/regras-folga");

  // O seed traz a regra de exemplo do R1 desativada (a geração automática de folgas está desligada).
  await expect(page.getByText(/ainda é valor de exemplo/)).toBeVisible();
  const linhaSabado = page.getByRole("row", { name: /Plantão no sábado/ });
  await expect(linhaSabado).toContainText("Sem folga");
  const mais = page.getByRole("button", { name: "Mais um dia: Plantão no sábado, R1" });
  await mais.click();
  await mais.click();
  await expect(linhaSabado).toContainText("sábado + 2 → segunda");
  await expect(page.getByRole("region", { name: "Simular" })).toContainText("R1: folga na segunda");

  // Mais um dia: muda a tradução e o simulador, e marca a alteração não salva.
  await page.getByRole("button", { name: "Mais um dia: Plantão no sábado, R1" }).click();
  await expect(linhaSabado).toContainText("sábado + 3 → terça");
  await expect(page.getByRole("region", { name: "Simular" })).toContainText("R1: folga na terça");
  await expect(page.getByText(/alteraç(ão|ões) não salva/)).toBeVisible();

  await page.getByRole("button", { name: "Salvar regras" }).click();
  await expect(page.getByRole("status").filter({ hasText: "1 regra salva" })).toBeVisible();
  // Salvar confirma a regra (deixa de ser exemplo) e registra a mudança com o valor anterior.
  await expect(page.getByText(/ainda é valor de exemplo/)).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Últimas mudanças" })).toContainText(/R1 · Plantão no sábado: .+ → 3 dias/);

  // Volta a "sem folga" para não afetar outros testes.
  const menos = page.getByRole("button", { name: "Menos um dia: Plantão no sábado, R1" });
  for (let i = 0; i < 3; i++) await menos.click();
  await page.getByRole("button", { name: "Salvar regras" }).click();
  await expect(page.getByRole("region", { name: "Últimas mudanças" })).toContainText(/R1 · Plantão no sábado: 3 dias → /);
});
