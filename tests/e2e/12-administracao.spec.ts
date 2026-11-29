import { expect, test } from "@playwright/test";
import { entrarComoAdmin, irPara } from "./ajudantes";

test("usuários: resumo, busca, filtros e ações no menu ⋯", async ({ page }) => {
  await entrarComoAdmin(page);
  await irPara(page, "/admin/usuarios");
  await expect(page.getByText("aguardam o primeiro acesso", { exact: true })).toBeVisible();

  // Busca por nome e filtro de perfil.
  await page.getByLabel("Buscar por nome ou e-mail").fill("Preceptor Dois");
  await page.getByLabel("Buscar por nome ou e-mail").press("Enter");
  await expect(page.getByRole("row").filter({ hasText: "Preceptor Dois" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Residente R1 1" })).toHaveCount(0);
  await irPara(page, "/admin/usuarios?perfil=RESIDENT");
  await expect(page.getByRole("row").filter({ hasText: "Coordenador Teste" })).toHaveCount(0);
  await expect(page.getByRole("row").filter({ hasText: "Residente R2 1" })).toContainText("R2");

  // As ações ficam no menu ⋯ e continuam pedindo confirmação.
  const linha = page.getByRole("row").filter({ hasText: "Residente R2 1" });
  await linha.getByLabel("Mais ações: Residente R2 1").click();
  await linha.getByRole("button", { name: "Desativar" }).click();
  const dialogo = page.getByRole("dialog", { name: "Desativar conta?" });
  await expect(dialogo).toContainText("perde o acesso imediatamente");
  await dialogo.getByRole("button", { name: "Cancelar" }).click();
  // Cancelar não muda nada: a conta não fica desativada.
  await expect(linha).not.toContainText("Desativada");
});

test("usuários: conta ligada a trabalho científico não é excluída, com mensagem clara", async ({ page }) => {
  await entrarComoAdmin(page);
  await irPara(page, "/admin/usuarios");
  const linha = page.getByRole("row").filter({ hasText: "Preceptor Dois" });
  await linha.getByLabel("Mais ações: Preceptor Dois").click();
  await linha.getByRole("button", { name: "Excluir" }).click();
  const dialogo = page.getByRole("dialog", { name: "Excluir conta permanentemente?" });
  await dialogo.getByRole("button", { name: "Excluir conta" }).click();
  await expect(dialogo).toContainText("ligada a 1 trabalho científico");
  await expect(dialogo).toContainText("Use Desativar");
  await dialogo.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("row").filter({ hasText: "Preceptor Dois" })).toBeVisible();
});

test("auditoria: ações em português, por área e por pessoa", async ({ page }) => {
  await entrarComoAdmin(page);
  await irPara(page, "/admin/auditoria?periodo=tudo");
  await expect(page.getByRole("heading", { name: "Auditoria", level: 1 })).toBeVisible();
  // Filtrar pela área Contas deixa só registros dessa área (ex.: primeiro acesso concluído).
  await page.getByLabel("Área").selectOption({ label: "Contas" });
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page).toHaveURL(/area=CONTAS/);
  const registros = page.getByRole("region", { name: "Registros de auditoria" });
  await expect(registros.getByRole("listitem").getByText("Escalas", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Pessoa")).toContainText("Todas as pessoas");
});
