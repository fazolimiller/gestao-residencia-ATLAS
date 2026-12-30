import { expect, test } from "@playwright/test";
import { entrarComoAdmin, entrarComoResidente, irPara } from "./ajudantes";

test("coordenação altera o ano e conclui a residência; o egresso só consulta o histórico", async ({ browser }) => {
  const coord = await (await browser.newContext()).newPage();
  await entrarComoAdmin(coord);
  await irPara(coord, "/admin/usuarios");

  // Exceção: R2 que repete o ano volta a R1.
  let linha = coord.getByRole("row").filter({ hasText: "Residente R2 6" });
  await linha.getByLabel("Mais ações: Residente R2 6").click();
  await linha.getByRole("button", { name: "Alterar ano" }).click();
  let janela = coord.getByRole("dialog", { name: "Alterar ano" });
  await janela.getByLabel("R1", { exact: false }).first().check();
  await janela.getByRole("button", { name: "Salvar" }).click();
  await expect(coord.getByText("Ano alterado para R1.")).toBeVisible();

  // Conclusão: R3 passa a egresso.
  linha = coord.getByRole("row").filter({ hasText: "Residente R3 6" });
  await linha.getByLabel("Mais ações: Residente R3 6").click();
  await linha.getByRole("button", { name: "Alterar ano" }).click();
  janela = coord.getByRole("dialog", { name: "Alterar ano" });
  await janela.getByLabel("Egresso (concluiu a residência)").check();
  await janela.getByRole("button", { name: "Salvar" }).click();
  // A linha passa para o grupo "Egressos".
  await expect(coord.getByRole("rowgroup").filter({ hasText: "Egressos · 1" })).toContainText("Residente R3 6");
  await irPara(coord, "/admin/usuarios?perfil=GRADUATE");
  await expect(coord.getByRole("row").filter({ hasText: "Residente R3 6" })).toContainText("Egresso");

  // O egresso sai das escalas.
  await irPara(coord, "/escalas/rodizio");
  await expect(coord.getByText("Residente R3 6")).toHaveCount(0);

  // O egresso entra e vê só a consulta do próprio histórico.
  const egresso = await (await browser.newContext()).newPage();
  await entrarComoResidente(egresso, "r3.6@atlas.test");
  await expect(egresso.getByText("Você concluiu a residência")).toBeVisible();
  const menu = egresso.getByRole("navigation", { name: "Principal" });
  await expect(menu.getByRole("button", { name: "Escalas" })).toHaveCount(0);
  await menu.getByRole("button", { name: "Desempenho" }).click();
  await expect(menu.getByRole("link", { name: "Histórico" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Feedback" })).toHaveCount(0);
  await menu.getByRole("button", { name: "Científico" }).click();
  await expect(menu.getByRole("link", { name: "Trabalhos" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Biblioteca" })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: /^TCIsim/ })).toBeVisible();

  // Páginas fora da consulta voltam ao Início, no servidor.
  await irPara(egresso, "/escalas/minha");
  await expect(egresso).toHaveURL(/\/$/);
  await irPara(egresso, "/cientifico/biblioteca");
  await expect(egresso).toHaveURL(/\/$/);
  await irPara(egresso, "/desempenho/historico");
  await expect(egresso.getByRole("heading", { name: "Histórico", level: 1 })).toBeVisible();
  await irPara(egresso, "/cientifico/trabalhos");
  await expect(egresso.getByRole("link", { name: "Novo trabalho" })).toHaveCount(0);
});
