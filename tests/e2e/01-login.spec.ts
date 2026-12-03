import { expect, test } from "@playwright/test";
import { entrarComoAdmin, entrarComoResidente, irPara } from "./ajudantes";

test.describe("Login e permissões por perfil", () => {
  test("recusa senha errada com mensagem única", async ({ page }) => {
    await irPara(page, "/login");
    await page.getByLabel("E-mail").fill("admin@atlas.test");
    await page.getByLabel("Senha", { exact: true }).fill("senha-errada");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "E-mail ou senha incorretos" })).toBeVisible();
    // O e-mail digitado não é apagado após o erro.
    await expect(page.getByLabel("E-mail")).toHaveValue("admin@atlas.test");
  });

  test("o botão do olho mostra e oculta a senha digitada", async ({ page }) => {
    await irPara(page, "/login");
    const campo = page.getByLabel("Senha", { exact: true });
    await campo.fill("segredo-123");
    await expect(campo).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Mostrar senha" }).click();
    await expect(campo).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Ocultar senha" }).click();
    await expect(campo).toHaveAttribute("type", "password");
  });

  test("rotas protegidas mandam para o login quando não há sessão", async ({ page }) => {
    await page.goto("/escalas/mes");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("o termo de uso e privacidade abre sem login, pelo link da tela de entrada", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("link", { name: "Termo de uso e privacidade" }).click();
    await expect(page).toHaveURL(/\/privacidade$/);
    await expect(page.getByRole("heading", { name: "Termo de uso e privacidade do Atlas", level: 1 })).toBeVisible();
    await expect(page.getByText("Onde ficam os dados")).toBeVisible();
  });

  test("a coordenação entra e vê o menu de administração", async ({ page }) => {
    await entrarComoAdmin(page);
    const menu = page.getByRole("navigation", { name: "Principal" });
    await expect(menu.getByRole("link", { name: "Usuários" })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Auditoria" })).toBeVisible();
    await menu.getByRole("button", { name: "Escalas" }).click();
    await expect(menu.getByRole("link", { name: "Serviços e feriados" })).toBeVisible();
  });

  test("residente faz o primeiro acesso (senha + termo) e não vê a administração", async ({ page }) => {
    await entrarComoResidente(page, "r1.1@atlas.test");
    const menu = page.getByRole("navigation", { name: "Principal" });
    await expect(menu.getByRole("button", { name: "Escalas" })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Usuários" })).toHaveCount(0);
    await expect(menu.getByRole("link", { name: "Auditoria" })).toHaveCount(0);
  });

  test("residente que digita a URL da administração é barrado no servidor", async ({ page }) => {
    await entrarComoResidente(page, "r1.1@atlas.test");
    await page.goto("/admin/usuarios");
    await expect(page).toHaveURL(/acesso=negado/);
    await expect(page.getByRole("alert").filter({ hasText: "não tem acesso" })).toBeVisible();
    await page.goto("/escalas/regras-folga");
    await expect(page).toHaveURL(/acesso=negado/);
  });

  test("o grupo Escalas do menu começa recolhido, abre e lembra a escolha", async ({ page }) => {
    await entrarComoAdmin(page);
    const menu = page.getByRole("navigation", { name: "Principal" });
    const grupo = menu.getByRole("button", { name: "Escalas" });
    await expect(grupo).toHaveAttribute("aria-expanded", "false");
    await expect(menu.getByRole("link", { name: "Escala do mês" })).toBeHidden();

    await grupo.click();
    await expect(grupo).toHaveAttribute("aria-expanded", "true");
    await menu.getByRole("link", { name: "Trocas" }).click();
    await expect(page).toHaveURL(/\/escalas\/trocas/);

    // Dentro do grupo, ele continua aberto depois de recarregar.
    await page.reload();
    await page.waitForLoadState("networkidle");
    await expect(menu.getByRole("button", { name: "Escalas" })).toHaveAttribute("aria-expanded", "true");

    // Recolher é lembrado, mesmo estando dentro do grupo.
    await menu.getByRole("button", { name: "Escalas" }).click();
    await page.reload();
    await page.waitForLoadState("networkidle");
    await expect(menu.getByRole("button", { name: "Escalas" })).toHaveAttribute("aria-expanded", "false");
  });

  test("apertar Sair numa página antiga (sessão já encerrada em outra aba) leva ao login sem erro", async ({ context }) => {
    const antiga = await context.newPage();
    await entrarComoAdmin(antiga);

    const outra = await context.newPage();
    await irPara(outra, "/");
    await outra.getByRole("button", { name: "Sair" }).click();
    await expect(outra).toHaveURL(/\/login$/);

    // A primeira aba ainda mostra a tela logada; a sessão, porém, já não existe.
    await antiga.getByRole("button", { name: "Sair" }).click();
    await expect(antiga).toHaveURL(/\/login$/);
    await expect(antiga.getByText("Algo deu errado")).toHaveCount(0);
  });

  test("sair volta ao login e encerra a sessão", async ({ page }) => {
    await entrarComoAdmin(page);
    await page.getByRole("button", { name: "Sair" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/");
    await expect(page).toHaveURL(/\/login$/);
  });
});
