import { expect, test } from "@playwright/test";
import { entrarComoAdmin, irPara } from "./ajudantes";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

test.describe("aviso de adicionar à tela inicial", () => {
  test.use({ userAgent: IPHONE, viewport: { width: 390, height: 844 }, hasTouch: true });

  test("no celular, aparece no Início com o passo a passo e some ao dispensar", async ({ page }) => {
    await entrarComoAdmin(page);
    const aviso = page.getByRole("complementary", { name: "Tenha o Atlas na tela inicial" });
    await expect(aviso).toBeVisible();
    await expect(aviso).toContainText("Adicionar à Tela de Início");
    await page.waitForTimeout(500); // fim da animação de entrada
    await page.screenshot({ path: "test-results/aviso-instalar-iphone.png" });

    await aviso.getByRole("button", { name: "Agora não" }).click();
    await expect(aviso).toHaveCount(0);
    // Dispensado: não volta ao recarregar.
    await irPara(page, "/");
    await page.waitForTimeout(1200);
    await expect(page.getByRole("complementary", { name: "Tenha o Atlas na tela inicial" })).toHaveCount(0);
  });
});

test("no computador, o aviso não aparece", async ({ page }) => {
  await entrarComoAdmin(page);
  await page.waitForTimeout(1200);
  await expect(page.getByRole("complementary", { name: "Tenha o Atlas na tela inicial" })).toHaveCount(0);
});
