import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { entrarComoAdmin, entrarComoResidente, irPara } from "./ajudantes";

const PASTA = path.join("test-results", "pdf");

async function baixar(page: Page, nomeArquivo: string) {
  await irPara(page, "/escalas/mes?mes=2026-12");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Exportar PDF" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("escala-2026-12.pdf");
  const destino = path.join(PASTA, nomeArquivo);
  await download.saveAs(destino);
  return readFile(destino);
}

test.describe("Exportar a escala do mês em PDF", () => {
  test("sem login, o endereço do PDF manda para o login", async ({ page }) => {
    await page.goto("/escalas/mes/pdf?mes=2026-12");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("coordenação e residente exportam a mesma escala", async ({ browser }) => {
    const ctxAdmin = await browser.newContext({ acceptDownloads: true });
    const ctxResidente = await browser.newContext({ acceptDownloads: true });
    const admin = await ctxAdmin.newPage();
    const residente = await ctxResidente.newPage();

    await entrarComoAdmin(admin);
    const pdfAdmin = await baixar(admin, "escala-coordenacao.pdf");
    expect(pdfAdmin.subarray(0, 5).toString()).toBe("%PDF-");
    const docAdmin = await PDFDocument.load(pdfAdmin);
    expect(docAdmin.getPageCount()).toBeGreaterThanOrEqual(1);
    expect(docAdmin.getTitle()).toBe("Escala de dezembro de 2026");

    await entrarComoResidente(residente, "r1.1@atlas.test");
    const pdfResidente = await baixar(residente, "escala-residente.pdf");
    expect(pdfResidente.subarray(0, 5).toString()).toBe("%PDF-");

    // Sem rascunhos: todos recebem a mesma escala.
    const docResidente = await PDFDocument.load(pdfResidente);
    expect(docResidente.getPageCount()).toBe(docAdmin.getPageCount());

    await ctxAdmin.close();
    await ctxResidente.close();
  });
});

test("o quadro de rodízio exporta o ano escolhido em PDF", async ({ browser }) => {
  const ctx = await browser.newContext({ acceptDownloads: true });
  const page = await ctx.newPage();
  await entrarComoResidente(page, "r2.1@atlas.test");
  await irPara(page, "/escalas/rodizio?ano=2026");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Exportar PDF" }).click()]);
  expect(download.suggestedFilename()).toBe("rodizio-2026-2027.pdf");
  const destino = path.join(PASTA, "rodizio.pdf");
  await download.saveAs(destino);
  const doc = await PDFDocument.load(await readFile(destino));
  expect(doc.getTitle()).toBe("Quadro de rodízio 2026/27");
  await ctx.close();
});
