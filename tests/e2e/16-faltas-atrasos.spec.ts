import { expect, test, type Page } from "@playwright/test";
import { dataEm, entrarComoAdmin, entrarComoResidente, irPara } from "./ajudantes";
import { isoParaBr } from "../../src/lib/datas";

const BASE = "/desempenho/faltas-atrasos";

/** Preenche o formulário de registro (preceptor: sem justificativa). */
async function registrarAtraso(page: Page, residente: string, previsto: string, chegada: string, comentario?: string) {
  await irPara(page, `${BASE}/novo`);
  await page.getByLabel("Residente").selectOption({ label: residente });
  await page.getByText("Chegou depois do horário").click();
  await page.getByLabel("Data", { exact: true }).fill(isoParaBr(dataEm(-1)));
  await page.getByLabel("Horário previsto").fill(previsto);
  await page.getByLabel("Horário em que chegou").fill(chegada);
  if (comentario) await page.getByLabel(/Comentário/).fill(comentario);
}

test("faltas e atrasos: preceptor registra, coordenação aprecia e o quadro soma só os injustificados; residente não tem acesso", async ({ browser }) => {
  const ctxPreceptor = await browser.newContext();
  const ctxAdmin = await browser.newContext();
  const ctxResidente = await browser.newContext();
  const preceptor = await ctxPreceptor.newPage();
  const admin = await ctxAdmin.newPage();
  const residente = await ctxResidente.newPage();

  // Preceptor: o atraso é calculado pelos horários e o registro fica aguardando a apreciação.
  await entrarComoResidente(preceptor, "preceptor2@atlas.test");
  await registrarAtraso(preceptor, "Residente R2 3", "07:00", "07:25", "Chegou depois da indução da primeira sala.");
  await expect(preceptor.getByText("Atraso de 25 min")).toBeVisible();
  await preceptor.getByRole("button", { name: "Enviar à coordenação" }).click();
  await expect(preceptor.getByText("Registro enviado à coordenação para apreciação.")).toBeVisible();
  const linha = preceptor.getByRole("row", { name: /Residente R2 3/ });
  await expect(linha.getByText("Aguardando apreciação")).toBeVisible();
  await expect(linha.getByRole("link", { name: "Editar" })).toBeVisible();
  // O preceptor não tem a aba de Apreciação.
  await expect(preceptor.getByRole("link", { name: /Apreciação/ })).toHaveCount(0);

  // Residente: não vê o item no menu nem abre a página.
  await entrarComoResidente(residente, "r2.3@atlas.test");
  await expect(residente.getByRole("link", { name: "Faltas e Atrasos" })).toHaveCount(0);
  await irPara(residente, BASE);
  await expect(residente.getByText("Seu perfil não tem acesso à página solicitada.")).toBeVisible();

  // Coordenação: aviso no Início, aceite como injustificado e o total no quadro.
  await entrarComoAdmin(admin);
  await expect(admin.getByRole("link", { name: /Faltas e atrasos.*aguardando apreciação/ })).toBeVisible();
  await irPara(admin, `${BASE}/apreciacao`);
  const cartao = admin.getByRole("listitem").filter({ hasText: "Residente R2 3" });
  await expect(cartao.getByText("Chegou depois da indução da primeira sala.")).toBeVisible();
  await cartao.getByRole("button", { name: "Aceitar como injustificado" }).click();
  await expect(cartao).toHaveCount(0);

  await irPara(admin, BASE);
  const noQuadro = admin.getByRole("row", { name: /Residente R2 3/ });
  await expect(noQuadro.getByRole("cell").nth(1)).toHaveText("1");
  await expect(noQuadro.getByRole("cell").nth(2)).toHaveText("25 min");

  // O preceptor vê o aceite e o quadro, só para leitura.
  await irPara(preceptor, `${BASE}/registros`);
  await expect(preceptor.getByRole("row", { name: /Residente R2 3/ }).getByText("Aceito")).toBeVisible();
  await expect(preceptor.getByRole("row", { name: /Residente R2 3/ }).getByRole("link", { name: "Editar" })).toHaveCount(0);
  await irPara(preceptor, BASE);
  await preceptor.getByRole("link", { name: /Residente R2 3/ }).click();
  await expect(preceptor.getByRole("heading", { name: "Residente R2 3", level: 1 })).toBeVisible();
  await expect(preceptor.getByRole("button", { name: "Excluir" })).toHaveCount(0);

  await ctxPreceptor.close();
  await ctxAdmin.close();
  await ctxResidente.close();
});

test("faltas e atrasos: preceptor cancela antes da apreciação; a recusa mostra o motivo; justificada não conta", async ({ browser }) => {
  const ctxPreceptor = await browser.newContext();
  const ctxAdmin = await browser.newContext();
  const preceptor = await ctxPreceptor.newPage();
  const admin = await ctxAdmin.newPage();

  await entrarComoResidente(preceptor, "preceptor2@atlas.test");

  // Cancelamento: some da apreciação.
  await registrarAtraso(preceptor, "Residente R3 4", "19:00", "19:40");
  await preceptor.getByRole("button", { name: "Enviar à coordenação" }).click();
  await preceptor.getByRole("row", { name: /Residente R3 4/ }).getByRole("button", { name: "Cancelar registro" }).click();
  await preceptor.getByRole("dialog").getByRole("button", { name: "Cancelar registro" }).click();
  await expect(preceptor.getByRole("row", { name: /Residente R3 4/ }).getByText("Cancelado")).toBeVisible();

  // Falta para recusar e atraso para aceitar como justificado.
  await irPara(preceptor, `${BASE}/novo`);
  await preceptor.getByLabel("Residente").selectOption({ label: "Residente R3 5" });
  await preceptor.getByLabel("Data", { exact: true }).fill(isoParaBr(dataEm(-2)));
  await preceptor.getByRole("button", { name: "Enviar à coordenação" }).click();
  await registrarAtraso(preceptor, "Residente R3 3", "07:00", "08:30");
  await preceptor.getByRole("button", { name: "Enviar à coordenação" }).click();

  await entrarComoAdmin(admin);
  await irPara(admin, `${BASE}/apreciacao`);
  await expect(admin.getByRole("listitem").filter({ hasText: "Residente R3 4" })).toHaveCount(0);

  await admin.getByRole("listitem").filter({ hasText: "Residente R3 5" }).getByRole("button", { name: "Recusar" }).click();
  const janela = admin.getByRole("dialog", { name: "Recusar registro" });
  await janela.getByRole("button", { name: "Recusar" }).click();
  await expect(janela.getByText("Escreva o motivo da recusa.")).toBeVisible();
  await janela.getByLabel("Motivo da recusa (obrigatório)").fill("Estava em estágio externo nesse dia.");
  await janela.getByRole("button", { name: "Recusar" }).click();
  await expect(admin.getByRole("listitem").filter({ hasText: "Residente R3 5" })).toHaveCount(0);

  await admin.getByRole("listitem").filter({ hasText: "Residente R3 3" }).getByRole("button", { name: "Aceitar como justificado" }).click();
  await expect(admin.getByRole("listitem").filter({ hasText: "Residente R3 3" })).toHaveCount(0);

  // Justificado fica no detalhe, mas não no total do quadro.
  await irPara(admin, BASE);
  await expect(admin.getByRole("row", { name: /Residente R3 3/ }).getByRole("cell").nth(2)).toHaveText("—");
  await admin.getByRole("link", { name: /Residente R3 3/ }).click();
  await expect(admin.getByText("Justificado · não conta")).toBeVisible();

  // O preceptor vê a recusa e o motivo.
  await irPara(preceptor, `${BASE}/registros?situacao=REJECTED`);
  await expect(preceptor.getByText("Estava em estágio externo nesse dia.")).toBeVisible();

  await ctxPreceptor.close();
  await ctxAdmin.close();
});
