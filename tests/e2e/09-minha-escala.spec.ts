import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { entrarComoAdmin, entrarComoResidente, irPara } from "./ajudantes";

test.describe("Minha escala", () => {
  test("sem login, o PDF individual manda para o login", async ({ page }) => {
    await page.goto("/escalas/minha/pdf?mes=2026-11");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("o residente vê o calendário, troca para lista e baixa o PDF só com a própria escala", async ({ browser }) => {
    const ctx = await browser.newContext({ acceptDownloads: true });
    const page = await ctx.newPage();
    await entrarComoResidente(page, "r1.3@atlas.test");
    await irPara(page, "/escalas/minha?mes=2026-11");

    await expect(page.getByRole("heading", { name: "Minha escala", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Estágio atual" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Resumo de novembro/i })).toBeVisible();
    await expect(page.getByRole("link", { name: "Pedir troca" }).first()).toHaveAttribute("href", "/escalas/trocas");

    await page.getByRole("link", { name: "Lista" }).click();
    await expect(page).toHaveURL(/ver=lista/);
    await expect(page.getByRole("region", { name: /Semana de 01\/11 a 07\/11/ })).toBeVisible();

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Exportar PDF do mês" }).click(),
    ]);
    expect(download.suggestedFilename()).toBe("minha-escala-2026-11.pdf");
    const destino = path.join("test-results", "pdf", "minha-escala.pdf");
    await download.saveAs(destino);
    const doc = await PDFDocument.load(await readFile(destino));
    expect(doc.getTitle()).toBe("Escala de Residente R1 3 (R1) · novembro de 2026");

    await ctx.close();
  });

  test("quem não é residente não tem escala individual nem o PDF dela", async ({ page }) => {
    await entrarComoAdmin(page);
    await irPara(page, "/escalas/minha");
    await expect(page.getByRole("heading", { name: "Somente para residentes" })).toBeVisible();
    const resposta = await page.request.get("/escalas/minha/pdf?mes=2026-11");
    expect(resposta.status()).toBe(403);
  });
});
