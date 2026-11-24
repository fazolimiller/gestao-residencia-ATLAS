import { expect, test } from "@playwright/test";
import { entrarComoAdmin, entrarComoResidente, irPara } from "./ajudantes";

test("os avisos ficam no painel do Início: a coordenação publica por ano, só o ano certo recebe e a leitura é contada", async ({ browser }) => {
  const titulo = "Simulado teórico do primeiro ano (teste automático)";

  const ctxAdmin = await browser.newContext();
  const ctxMe1 = await browser.newContext();
  const ctxMe2 = await browser.newContext();
  const admin = await ctxAdmin.newPage();
  const me1 = await ctxMe1.newPage();
  const me2 = await ctxMe2.newPage();

  // 1) Coordenação publica para o ME1 pelo botão "Novo aviso" do painel.
  await entrarComoAdmin(admin);
  await admin.getByRole("button", { name: "Novo aviso" }).click();
  const janela = admin.getByRole("dialog", { name: "Novo aviso" });
  await janela.getByLabel("Título").fill(titulo);
  await janela.getByLabel("Texto").fill("Simulado na próxima semana. Chegar 15 minutos antes.");
  await janela.getByLabel("Categoria").selectOption("Prova");
  await janela.getByLabel("Quem recebe").selectOption("YEAR");
  await janela.getByLabel("Ano da residência").selectOption("ME1");
  await janela.getByRole("button", { name: "Publicar aviso" }).click();
  await expect(janela).toBeHidden();
  const painelAdmin = admin.getByRole("complementary", { name: "Avisos" });
  await expect(painelAdmin.getByText(titulo)).toBeVisible();

  // 2) Residente do ME1 é notificado, vê o aviso como não lido e, ao abrir, ele passa a lido.
  await entrarComoResidente(me1, "me1.1@atlas.test");
  await expect(me1.getByRole("button", { name: /Notificações: \d+ não lida/ })).toBeVisible();
  const painelMe1 = me1.getByRole("complementary", { name: "Avisos" });
  const aviso = painelMe1.getByRole("listitem").filter({ hasText: titulo });
  await expect(aviso.getByRole("img", { name: "Não lido" })).toBeVisible();
  await aviso.getByText(titulo).click();
  await expect(aviso).toContainText("Chegar 15 minutos antes.");
  await expect(aviso.getByRole("img", { name: "Não lido" })).toHaveCount(0);
  await expect(painelMe1.getByRole("button", { name: "Novo aviso" })).toHaveCount(0);

  // 3) Residente de outro ano não vê o aviso.
  await entrarComoResidente(me2, "me2.1@atlas.test");
  await expect(me2.getByRole("complementary", { name: "Avisos" })).toBeVisible();
  await expect(me2.getByText(titulo)).toHaveCount(0);

  // 4) O endereço antigo /avisos leva ao painel do Início.
  await me1.goto("/avisos");
  await expect(me1).toHaveURL(/\/#avisos$/);

  // 5) A coordenação vê que 1 de 6 leram.
  await irPara(admin, "/");
  const naLista = admin.getByRole("complementary", { name: "Avisos" }).getByRole("listitem").filter({ hasText: titulo });
  await naLista.getByText(titulo).click();
  await expect(naLista).toContainText("1 de 6 leram");

  await ctxAdmin.close();
  await ctxMe1.close();
  await ctxMe2.close();
});
