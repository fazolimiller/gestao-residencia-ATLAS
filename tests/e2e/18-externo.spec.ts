import { expect, test } from "@playwright/test";
import { entrarComoAdmin, irPara } from "./ajudantes";

test("residente Externo não entra na escala diária, mas entra no noturno", async ({ page }) => {
  await entrarComoAdmin(page);
  await irPara(page, "/escalas/mes?mes=2026-12");
  const dia = "15/12";
  await page.getByRole("button", { name: `Adicionar residente em Ambulatório em ${dia}` }).click();
  const diaria = page.getByLabel(`Escolher residente para Ambulatório em ${dia}`);
  await expect(diaria.locator("option", { hasText: "Residente Externo 1" })).toHaveCount(0);
  await expect(diaria.locator("option", { hasText: "Residente R1 1" })).toHaveCount(1);

  await page.getByRole("button", { name: `Adicionar residente em Noturno 19h–22h em ${dia}` }).click();
  const noturno = page.getByLabel(`Escolher residente para Noturno 19h–22h em ${dia}`);
  await expect(noturno.locator("option", { hasText: "Residente Externo 1" })).toHaveCount(1);
});

test("residente Externo não entra na rotina automática do Início", async ({ page }) => {
  await entrarComoAdmin(page);
  await irPara(page, "/");
  await expect(page.getByRole("heading", { name: /no serviço/i }).first()).toBeVisible();
  await expect(page.locator('[title="Residente Externo 1"]')).toHaveCount(0);
  await expect(page.locator('[title="Residente R1 1"], [title^="Residente R"]').first()).toBeAttached();
});
