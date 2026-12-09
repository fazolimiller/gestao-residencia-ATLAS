import { expect, test } from "@playwright/test";
import { entrarComoAdmin, entrarComoResidente, irPara, rotuloNoMes } from "./ajudantes";

/** Mês sem dados de demonstração: três meses à frente de hoje. */
function mesAlvo() {
  const hoje = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) + "T00:00:00Z");
  hoje.setUTCMonth(hoje.getUTCMonth() + 3, 1);
  return hoje.toISOString().slice(0, 7);
}

test("a coordenação monta a escala do mês e ela vale na hora: o residente vê e é avisado", async ({ browser }) => {
  const mes = mesAlvo();
  const [, mm] = mes.split("-");
  const dia = `10/${mm}`;
  const nome = "Residente R1 1";

  const ctxAdmin = await browser.newContext();
  const ctxResidente = await browser.newContext();
  const admin = await ctxAdmin.newPage();
  const residente = await ctxResidente.newPage();

  // 1) Coordenação escala um residente no plantão noturno do dia 10.
  await entrarComoAdmin(admin);
  await irPara(admin, `/escalas/mes?mes=${mes}`);
  await admin.getByRole("button", { name: `Adicionar residente em Noturno 19h–22h em ${dia}` }).click();
  await admin.getByLabel(`Escolher residente para Noturno 19h–22h em ${dia}`).selectOption({ label: rotuloNoMes("R1", 1, mes) });
  await admin.getByRole("button", { name: `Confirmar residente em Noturno 19h–22h em ${dia}` }).click();
  const linha = admin.getByRole("row").filter({ has: admin.getByRole("rowheader", { name: new RegExp(`^${dia}`) }) });
  await expect(linha).toContainText(nome);
  // Não há rascunho nem botão de publicar.
  await expect(admin.getByRole("button", { name: /Publicar escala/ })).toHaveCount(0);

  // 2) O residente vê na hora (sem editar) e recebe o aviso da coordenação.
  await entrarComoResidente(residente, "r1.1@atlas.test");
  await irPara(residente, `/escalas/mes?mes=${mes}`);
  await expect(residente.getByRole("row").filter({ hasText: nome })).toContainText(dia);
  await expect(residente.getByRole("button", { name: /Adicionar residente/ })).toHaveCount(0);
  await residente.getByRole("button", { name: /Notificações/ }).first().click();
  await expect(residente.getByText(/A coordenação escalou você em .*\(escala do noturno\)/)).toBeVisible();

  await ctxAdmin.close();
  await ctxResidente.close();
});
