import { expect, test } from "@playwright/test";
import { entrarComoAdmin, entrarComoResidente, irPara } from "./ajudantes";

/** Mês sem dados de demonstração: três meses à frente de hoje. */
function mesAlvo() {
  const hoje = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) + "T00:00:00Z");
  hoje.setUTCMonth(hoje.getUTCMonth() + 3, 1);
  return hoje.toISOString().slice(0, 7);
}

test("a coordenação monta e publica a escala do mês; o residente só vê depois de publicada", async ({ browser }) => {
  const mes = mesAlvo();
  const [, mm] = mes.split("-");
  const dia = `10/${mm}`;
  const nome = "Residente ME1 1";

  const ctxAdmin = await browser.newContext();
  const ctxResidente = await browser.newContext();
  const admin = await ctxAdmin.newPage();
  const residente = await ctxResidente.newPage();

  // 1) Coordenação escala um residente no plantão noturno do dia 10.
  await entrarComoAdmin(admin);
  await irPara(admin, `/escalas/mes?mes=${mes}`);
  await admin.getByRole("button", { name: `Adicionar residente em Noturno 19h–22h em ${dia}` }).click();
  await admin.getByLabel(`Escolher residente para Noturno 19h–22h em ${dia}`).selectOption({ label: `${nome} (ME1)` });
  await admin.getByRole("button", { name: `Confirmar residente em Noturno 19h–22h em ${dia}` }).click();
  const linha = admin.getByRole("row").filter({ has: admin.getByRole("rowheader", { name: new RegExp(`^${dia}`) }) });
  await expect(linha).toContainText(nome);
  // Ainda é rascunho: aparece em itálico/rascunho só para a coordenação.
  await expect(admin.getByText(/1 item\(ns\) em rascunho neste mês/)).toBeVisible();

  // 2) O residente não vê o rascunho.
  await entrarComoResidente(residente, "me1.1@atlas.test");
  await irPara(residente, `/escalas/mes?mes=${mes}`);
  await expect(residente.getByRole("row").filter({ hasText: nome })).toHaveCount(0);
  await expect(residente.getByRole("button", { name: /Adicionar residente/ })).toHaveCount(0);
  await expect(residente.getByRole("button", { name: "Publicar escala do mês" })).toHaveCount(0);

  // 3) A coordenação publica (com confirmação).
  await admin.getByRole("button", { name: "Publicar escala do mês" }).click();
  const dialogo = admin.getByRole("dialog", { name: "Publicar a escala do mês?" });
  await dialogo.getByRole("button", { name: "Publicar escala do mês" }).click();
  await expect(admin.getByText(/Nenhuma publicação neste mês/)).toHaveCount(0);
  await expect(admin.getByText(/1 de plantão/)).toBeVisible();

  // 4) Agora o residente vê, e recebe a notificação de escala publicada.
  await irPara(residente, `/escalas/mes?mes=${mes}`);
  await expect(residente.getByRole("row").filter({ hasText: nome })).toContainText(dia);
  await expect(residente.getByRole("button", { name: /Notificações: \d+ não lida/ })).toBeVisible();

  await ctxAdmin.close();
  await ctxResidente.close();
});
