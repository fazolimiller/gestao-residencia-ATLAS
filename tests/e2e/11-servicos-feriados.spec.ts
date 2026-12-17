import { expect, test } from "@playwright/test";
import { entrarComoAdmin, entrarComoResidente, irPara } from "./ajudantes";

test("serviços: criar no painel, desativar e excluir o que nunca foi usado", async ({ page }) => {
  const nome = `Serviço de teste ${Date.now()}`;
  await entrarComoAdmin(page);
  await irPara(page, "/escalas/cadastros");

  await page.getByRole("button", { name: "Novo serviço" }).click();
  const painel = page.getByRole("dialog", { name: "Novo serviço" });
  await painel.getByLabel("Nome").fill(nome);
  await painel.getByText("Externo", { exact: true }).click();
  await painel.getByLabel("Escala diária").check();
  await painel.getByRole("button", { name: "Mais um residente" }).click();
  await painel.getByRole("button", { name: "Cadastrar serviço" }).click();
  await expect(painel).toBeHidden();

  const linha = page.getByRole("row").filter({ hasText: nome });
  await expect(linha).toContainText("Externo");
  await expect(linha).toContainText("1 residente");
  await expect(linha).toContainText("nunca usado");

  // Desativar leva para "Inativos", onde dá para excluir (não tem histórico).
  await linha.getByRole("switch", { name: `${nome} ativo` }).click();
  await page.getByText(/Inativos \(\d+\)/).click();
  const inativa = page.getByRole("row").filter({ hasText: nome });
  await expect(inativa.getByRole("switch")).toHaveAttribute("aria-checked", "false");
  await inativa.getByRole("button", { name: "Excluir" }).click();
  await page.getByRole("dialog", { name: "Excluir serviço?" }).getByRole("button", { name: "Excluir" }).click();
  await expect(page.getByRole("row").filter({ hasText: nome })).toHaveCount(0);
});

test("feriados: o calendário do ano separa nacional de local; o local entra e sai pela lista", async ({ page }) => {
  await entrarComoAdmin(page);
  await irPara(page, "/escalas/cadastros?aba=feriados&ano=2031");

  const lista = page.getByRole("region", { name: "Feriados" });
  await lista.getByRole("button", { name: "Importar nacionais de 2031" }).click();
  await expect(lista.getByRole("listitem").filter({ hasText: "Natal" })).toContainText("Nacional");

  await page.getByLabel("De", { exact: true }).fill("09/07/2031");
  await page.getByLabel("Nome", { exact: true }).fill("Feriado municipal de teste");
  await page.getByRole("button", { name: "Adicionar" }).click();
  const local = lista.getByRole("listitem").filter({ hasText: "Feriado municipal de teste" });
  await expect(local).toContainText("Local");

  await local.getByRole("button", { name: "Excluir" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Excluir" }).click();
  await expect(local).toHaveCount(0);
});

test("feriados: o local pode ser um período, listado em uma linha e excluído de uma vez", async ({ page }) => {
  await entrarComoAdmin(page);
  await irPara(page, "/escalas/cadastros?aba=feriados&ano=2031");

  const lista = page.getByRole("region", { name: "Feriados" });
  await page.getByLabel("De", { exact: true }).fill("14/08/2031");
  await page.getByLabel(/^Até/).fill("16/08/2031");
  await page.getByLabel("Nome", { exact: true }).fill("Festa da cidade de teste");
  await page.getByRole("button", { name: "Adicionar" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Feriado cadastrado em 3 dias." })).toBeVisible();
  const periodo = lista.getByRole("listitem").filter({ hasText: "Festa da cidade de teste" });
  await expect(periodo).toHaveCount(1);
  await expect(periodo).toContainText("até 16/08 · 3 dias");

  // Dia já ocupado por outro feriado: nada é gravado.
  await page.getByLabel("De", { exact: true }).fill("15/08/2031");
  await page.getByLabel("Nome", { exact: true }).fill("Outro feriado de teste");
  await page.getByRole("button", { name: "Adicionar" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Já existe um feriado em 15/08/2031." })).toBeVisible();

  await periodo.getByRole("button", { name: "Excluir" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Excluir" }).click();
  await expect(periodo).toHaveCount(0);
});

test("residente não acessa Serviços e feriados", async ({ page }) => {
  await entrarComoResidente(page, "r1.2@atlas.test");
  await page.goto("/escalas/cadastros");
  await expect(page).toHaveURL(/acesso=negado/);
});
