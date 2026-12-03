import { expect, test } from "@playwright/test";
import { entrarComoAdmin, entrarComoResidente, irPara } from "./ajudantes";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

test("trocas: residente pede com anexo; preceptor só lê; coordenação responde e o pedido vai para o histórico", async ({ browser }) => {
  const nome = "Residente R1 2";
  const pedidoTexto = "Trocar o meu noturno de 12/12 com o da colega no dia 19/12; ela já concordou.";
  const contextos = await Promise.all([1, 2, 3, 4].map(() => browser.newContext()));
  const [residente, outro, preceptor, admin] = await Promise.all(contextos.map((c) => c.newPage()));

  // 1) Residente: o endereço antigo leva a Trocas; pede com texto livre e um PDF.
  await entrarComoResidente(residente, "r1.2@atlas.test");
  await irPara(residente, "/escalas/folgas");
  await expect(residente).toHaveURL(/\/escalas\/trocas$/);
  await expect(residente.getByRole("heading", { name: "Trocas", level: 1 })).toBeVisible();
  await residente.getByLabel("O que você quer trocar?").fill(pedidoTexto);
  await residente.getByLabel("Anexos (opcional)").setInputFiles({ name: "combinado.pdf", mimeType: "application/pdf", buffer: PDF });
  await residente.getByRole("button", { name: "Enviar pedido" }).click();
  await expect(residente.getByRole("status").filter({ hasText: "Pedido enviado" })).toBeVisible();
  const meuPedido = residente.getByRole("listitem").filter({ hasText: pedidoTexto });
  await expect(meuPedido).toContainText("Aguardando resposta");
  const linkAnexo = await meuPedido.getByRole("link", { name: /combinado\.pdf/ }).getAttribute("href");
  expect((await residente.request.get(linkAnexo!)).status()).toBe(200);

  // Um segundo pedido, que o residente cancela (fica no histórico como cancelado).
  await residente.getByLabel("O que você quer trocar?").fill("Pedido que vou cancelar em seguida.");
  await residente.getByRole("button", { name: "Enviar pedido" }).click();
  const aCancelar = residente.getByRole("listitem").filter({ hasText: "Pedido que vou cancelar em seguida." });
  await aCancelar.getByRole("button", { name: "Cancelar pedido" }).click();
  await residente.getByRole("dialog").getByRole("button", { name: "Cancelar pedido" }).click();
  await expect(residente.getByRole("listitem").filter({ hasText: "Pedido que vou cancelar em seguida." })).toContainText("Cancelado");

  // E um terceiro, que a coordenação vai excluir.
  await residente.getByLabel("O que você quer trocar?").fill("Pedido enviado por engano.");
  await residente.getByRole("button", { name: "Enviar pedido" }).click();
  await expect(residente.getByRole("listitem").filter({ hasText: "Pedido enviado por engano." })).toBeVisible();

  // 2) Outro residente não vê o pedido nem baixa o anexo.
  await entrarComoResidente(outro, "r1.6@atlas.test");
  await irPara(outro, "/escalas/trocas");
  await expect(outro.getByText(pedidoTexto)).toHaveCount(0);
  expect((await outro.request.get(linkAnexo!)).status()).toBe(404);

  // 3) Preceptor vê e baixa, mas não responde nem exclui.
  await entrarComoResidente(preceptor, "preceptor3@atlas.test");
  await irPara(preceptor, "/escalas/trocas");
  await expect(preceptor.getByText(pedidoTexto)).toBeVisible();
  expect((await preceptor.request.get(linkAnexo!)).status()).toBe(200);
  await expect(preceptor.getByRole("button", { name: "Responder e finalizar" })).toHaveCount(0);
  await expect(preceptor.getByRole("button", { name: "Excluir pedido" })).toHaveCount(0);

  // 4) Coordenação: aviso no sino, atalho no Início, exclui um pedido e responde outro.
  await entrarComoAdmin(admin);
  await expect(admin.getByRole("link", { name: /Pedidos de troca.*aguardando resposta/ })).toBeVisible();
  await admin.getByRole("button", { name: /Notificações/ }).first().click();
  await expect(admin.getByText(`${nome} fez um pedido de troca.`).first()).toBeVisible();
  await admin.keyboard.press("Escape");
  await irPara(admin, "/escalas/trocas");

  const engano = admin.getByRole("listitem").filter({ hasText: "Pedido enviado por engano." });
  await engano.getByRole("button", { name: "Excluir pedido" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Excluir pedido" }).click();
  await expect(admin.getByText("Pedido enviado por engano.")).toHaveCount(0);

  const pedido = admin.getByRole("listitem").filter({ hasText: pedidoTexto });
  await expect(pedido).toContainText(nome);
  // Sem o resultado marcado, o navegador não envia; com texto e "Atendido", vai para o histórico.
  await pedido.getByLabel("Atendido").check();
  await pedido.getByLabel("Resposta").fill("Feito. Ajustei na Escala do mês.");
  await pedido.getByRole("button", { name: "Responder e finalizar" }).click();
  const noHistorico = admin.getByRole("region", { name: "Histórico" }).getByRole("listitem").filter({ hasText: pedidoTexto });
  await expect(noHistorico).toContainText("Atendido");
  await expect(noHistorico).toContainText("Feito. Ajustei na Escala do mês.");
  await expect(noHistorico.getByRole("button", { name: "Excluir pedido" })).toHaveCount(0);

  // 5) O residente é avisado e vê a resposta no histórico, sem poder cancelar.
  await irPara(residente, "/escalas/trocas");
  await residente.getByRole("button", { name: /Notificações/ }).first().click();
  await expect(residente.getByText(/A coordenação respondeu o seu pedido de troca/).first()).toBeVisible();
  await expect(residente.getByText(/A coordenação excluiu o seu pedido de troca/).first()).toBeVisible();
  await residente.keyboard.press("Escape");
  const respondido = residente.getByRole("region", { name: "Histórico" }).getByRole("listitem").filter({ hasText: pedidoTexto });
  await expect(respondido).toContainText("Atendido");
  await expect(respondido).toContainText("Feito. Ajustei na Escala do mês.");
  await expect(respondido.getByRole("button", { name: "Cancelar pedido" })).toHaveCount(0);

  for (const c of contextos) await c.close();
});
