import { expect, test } from "@playwright/test";
import { entrarComoAdmin, entrarComoResidente, irPara } from "./ajudantes";

test("a coordenação publica um aviso por ano; só o ano certo recebe, e a leitura é contada", async ({ browser }) => {
  const titulo = "Simulado teórico do primeiro ano (teste automático)";

  const ctxAdmin = await browser.newContext();
  const ctxMe1 = await browser.newContext();
  const ctxMe2 = await browser.newContext();
  const admin = await ctxAdmin.newPage();
  const me1 = await ctxMe1.newPage();
  const me2 = await ctxMe2.newPage();

  // 1) Coordenação publica para o ME1.
  await entrarComoAdmin(admin);
  await irPara(admin, "/avisos");
  await admin.getByLabel("Título").fill(titulo);
  await admin.getByLabel("Texto").fill("Simulado na próxima semana. Chegar 15 minutos antes.");
  await admin.getByLabel("Categoria").selectOption("Prova");
  await admin.getByLabel("Quem recebe").selectOption("YEAR");
  await admin.getByLabel("Ano da residência").selectOption("ME1");
  await admin.getByRole("button", { name: "Publicar aviso" }).click();
  await expect(admin.getByRole("status").filter({ hasText: "Aviso publicado para 6 pessoa(s)" })).toBeVisible();

  // 2) Residente do ME1 é notificado, vê o aviso como não lido e, ao abrir, ele passa a lido.
  await entrarComoResidente(me1, "me1.1@atlas.test");
  await expect(me1.getByRole("button", { name: /Notificações: \d+ não lida/ })).toBeVisible();
  await irPara(me1, "/avisos");
  const aviso = me1.getByRole("listitem").filter({ hasText: titulo });
  await expect(aviso.getByRole("img", { name: "Não lido" })).toBeVisible();
  await aviso.getByText(titulo).click();
  await expect(aviso).toContainText("Chegar 15 minutos antes.");
  await expect(aviso.getByRole("img", { name: "Não lido" })).toHaveCount(0);

  // 3) Residente de outro ano não vê o aviso.
  await entrarComoResidente(me2, "me2.1@atlas.test");
  await irPara(me2, "/avisos");
  await expect(me2.getByText(titulo)).toHaveCount(0);
  await expect(me2.getByRole("button", { name: "Publicar aviso" })).toHaveCount(0);

  // 4) A coordenação vê que 1 de 6 leram.
  await irPara(admin, "/avisos");
  const naLista = admin.getByRole("listitem").filter({ hasText: titulo });
  await naLista.getByText(titulo).click();
  await expect(naLista).toContainText("1 de 6 leram");

  await ctxAdmin.close();
  await ctxMe1.close();
  await ctxMe2.close();
});
