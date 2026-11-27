import { expect, test } from "@playwright/test";
import { dataEm, entrarComoAdmin, entrarComoResidente, formatoBr, irPara } from "./ajudantes";

test("o residente pede folga, a coordenação aprova e o residente é avisado", async ({ browser }) => {
  const nome = "Residente R1 1";
  const dataPedida = dataEm(40);
  const [, mm, dd] = dataPedida.split("-");

  const ctxAdmin = await browser.newContext();
  const ctxResidente = await browser.newContext();
  const admin = await ctxAdmin.newPage();
  const residente = await ctxResidente.newPage();

  // 1) Residente faz o pedido.
  await entrarComoResidente(residente, "r1.1@atlas.test");
  await irPara(residente, "/escalas/folgas");
  // O botão do calendário existe e a data escolhida nele aparece em dd/mm/aaaa.
  await expect(residente.getByRole("button", { name: "Abrir calendário" }).first()).toBeVisible();
  await residente.locator('input[type="date"]').first().fill("2030-12-05");
  await expect(residente.getByLabel("Início")).toHaveValue("05/12/2030");
  await residente.getByLabel("Início").fill(formatoBr(dataPedida));
  await residente.getByLabel("Motivo (opcional)").fill("Consulta médica de rotina.");
  await residente.getByRole("button", { name: "Enviar pedido" }).click();
  await expect(residente.getByRole("status").filter({ hasText: "Pedido enviado" })).toBeVisible();
  await expect(residente.getByText("Pendente").first()).toBeVisible();

  // Pedido no passado é recusado, sem perder o que foi digitado.
  await residente.getByLabel("Início").fill("10/01/2020");
  await residente.getByRole("button", { name: "Enviar pedido" }).click();
  await expect(residente.getByRole("alert").filter({ hasText: "hoje ou em uma data futura" })).toBeVisible();

  // 2) A coordenação recebe a notificação e vê o pedido na fila.
  await entrarComoAdmin(admin);
  await expect(admin.getByRole("button", { name: /Notificações: \d+ não lida/ })).toBeVisible();
  await irPara(admin, "/escalas/folgas");
  const pedido = admin.getByRole("listitem").filter({ hasText: nome }).filter({ hasText: formatoBr(dataPedida) });
  await expect(pedido).toContainText("Consulta médica de rotina.");

  // Recusar exige motivo.
  await pedido.getByRole("button", { name: "Recusar" }).click();
  const recusa = admin.getByRole("dialog", { name: "Recusar pedido" });
  await recusa.getByRole("button", { name: "Recusar" }).click();
  await expect(recusa.getByRole("alert")).toContainText("explique o motivo");
  await recusa.getByRole("button", { name: "Cancelar" }).click();

  // 3) Aprova com observação.
  await pedido.getByRole("button", { name: "Aprovar" }).click();
  const aprovacao = admin.getByRole("dialog", { name: "Aprovar pedido" });
  await aprovacao.getByLabel("Observação (opcional)").fill("Aprovado, bom descanso.");
  await aprovacao.getByRole("button", { name: "Aprovar" }).click();
  // O pedido sai da fila e vai para o Registro, com a decisão e a observação.
  const noRegistro = admin.getByRole("row").filter({ hasText: nome }).filter({ hasText: "Aprovado" }).first();
  await expect(noRegistro).toBeVisible();
  await expect(noRegistro).toContainText("Aprovado, bom descanso.");

  // 4) A folga aprovada aparece na coluna Folga da escala do mês.
  await irPara(admin, `/escalas/mes?mes=${dataPedida.slice(0, 7)}`);
  const linha = admin.getByRole("row").filter({ has: admin.getByRole("rowheader", { name: new RegExp(`^${dd}/${mm}`) }) });
  await expect(linha).toContainText(nome);

  // 5) O residente foi notificado e vê o status.
  await irPara(residente, "/escalas/folgas");
  await residente.getByRole("button", { name: /Notificações: \d+ não lida/ }).click();
  await expect(residente.getByRole("region", { name: "Lista de notificações" })).toContainText("foi aprovado");
  await residente.keyboard.press("Escape");
  await expect(residente.getByText("Aprovado").first()).toBeVisible();
  await expect(residente.getByText("Observação da coordenação: Aprovado, bom descanso.")).toBeVisible();

  await ctxAdmin.close();
  await ctxResidente.close();
});
