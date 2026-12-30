import { expect, test } from "@playwright/test";
import { entrarComoAdmin, entrarComoResidente, irPara } from "./ajudantes";

test("perfil: a pessoa edita os próprios dados; a coordenação vê e também corrige", async ({ browser }) => {
  const residente = await (await browser.newContext()).newPage();
  await entrarComoResidente(residente, "r1.6@atlas.test");

  // O nome no menu leva ao perfil.
  await residente.getByRole("navigation", { name: "Principal" }); // menu carregado
  await residente.getByRole("link", { name: /Residente R1 6/ }).first().click();
  await expect(residente).toHaveURL(/\/perfil$/);
  await expect(residente.getByRole("heading", { name: "Meu perfil", level: 1 })).toBeVisible();

  // Telefone inválido é recusado; o que foi digitado continua no formulário.
  await residente.getByLabel("Telefone (WhatsApp)").first().fill("1234");
  await residente.getByRole("button", { name: "Salvar" }).click();
  await expect(residente.getByRole("region", { name: "Editar perfil" }).getByRole("alert")).toContainText("Telefone inválido");

  await residente.getByLabel("Telefone (WhatsApp)").first().fill("11912345678");
  await expect(residente.getByLabel("Telefone (WhatsApp)").first()).toHaveValue("(11) 91234-5678");
  await residente.getByLabel("Nome", { exact: true }).fill("Contato Fictício");
  await residente.getByLabel("Telefone (WhatsApp)").nth(1).fill("21987654321");
  await residente.getByLabel("Endereço").fill("Rua Fictícia, 100, Bairro Teste, Cidade Exemplo");
  await residente.getByLabel("Data de nascimento").fill("15/06/1995");
  await residente.getByLabel("CRM").fill("123456");
  await residente.getByLabel("Estado").selectOption("SP");
  // CPF fictício com dígitos verificadores válidos; primeiro um inválido.
  await residente.getByLabel("CPF").fill("00000027121");
  await residente.getByRole("button", { name: "Salvar" }).click();
  await expect(residente.getByRole("region", { name: "Editar perfil" }).getByRole("alert")).toContainText("CPF inválido");
  await residente.getByLabel("CPF").fill("00000027120");
  await expect(residente.getByLabel("CPF")).toHaveValue("000.000.271-20");
  await residente.getByLabel("RG").fill("12.345.678-x");
  await residente.getByRole("button", { name: "Salvar" }).click();
  await expect(residente.getByRole("status")).toContainText("Perfil salvo.");
  await residente.screenshot({ path: "test-results/perfil.png", fullPage: true });

  // Ninguém além da coordenação vê o perfil dos outros.
  await irPara(residente, "/admin/usuarios");
  await expect(residente).toHaveURL(/acesso=negado/);

  // A coordenação vê, com os botões de ligar e WhatsApp.
  const coord = await (await browser.newContext()).newPage();
  await entrarComoAdmin(coord);
  await irPara(coord, "/admin/usuarios");
  await coord.getByRole("link", { name: "Residente R1 6" }).click();
  await expect(coord.getByRole("heading", { name: "Perfil", level: 1 })).toBeVisible();
  await expect(coord.getByText("(11) 91234-5678")).toBeVisible();
  await expect(coord.getByText("Contato Fictício")).toBeVisible();
  await expect(coord.getByRole("link", { name: "WhatsApp" }).first()).toHaveAttribute("href", "https://wa.me/5511912345678");
  await expect(coord.getByText("Rua Fictícia, 100").first()).toBeVisible();
  await expect(coord.getByText("15/06/1995")).toBeVisible();
  await expect(coord.getByText("123456/SP")).toBeVisible();
  await expect(coord.getByText("000.000.271-20")).toBeVisible();
  await expect(coord.getByText("12.345.678-X")).toBeVisible();

  // A coordenação também corrige o perfil; a mudança aparece para a pessoa.
  const edicao = coord.getByRole("region", { name: "Editar perfil" });
  await edicao.getByLabel("Telefone (WhatsApp)").first().fill("11988887777");
  await edicao.getByRole("button", { name: "Salvar" }).click();
  await expect(edicao.getByRole("status")).toContainText("Perfil salvo.");
  await irPara(residente, "/perfil");
  await expect(residente.getByLabel("Telefone (WhatsApp)").first()).toHaveValue("(11) 98888-7777");
});

test("o logo do Atlas no menu volta ao Início", async ({ page }) => {
  await entrarComoAdmin(page);
  await irPara(page, "/escalas/cadastros");
  await page.getByRole("link", { name: "Atlas: voltar à página inicial" }).first().click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Início", level: 1 })).toBeVisible();
});

test("serviços: Excluir aparece também no serviço já usado e explica por que não pode", async ({ page }) => {
  await entrarComoAdmin(page);
  await irPara(page, "/escalas/cadastros");
  const usado = page
    .getByRole("table", { name: "Serviços cadastrados" })
    .getByRole("row")
    .filter({ hasNot: page.getByText("nunca usado") })
    .filter({ has: page.getByRole("button", { name: "Excluir" }) })
    .first();
  await usado.getByRole("button", { name: "Excluir" }).click();
  const dialogo = page.getByRole("dialog", { name: "Excluir serviço?" });
  await expect(dialogo).toContainText("não pode ser excluído");
  await dialogo.getByRole("button", { name: "Excluir" }).click();
  await expect(page.getByText(/Para não perder o histórico, use Desativar/)).toBeVisible();
});

test("Científico tem o link do simulador TCIsim, que abre em outra aba", async ({ page }) => {
  await entrarComoResidente(page, "r2.1@atlas.test");
  await irPara(page, "/cientifico/trabalhos");
  const link = page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: /^TCIsim/ });
  await expect(link).toHaveAttribute("href", "https://fazolimiller.github.io/tivasimulator/");
  await expect(link).toHaveAttribute("target", "_blank");
});
