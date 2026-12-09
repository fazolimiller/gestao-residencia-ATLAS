import { expect, type Page } from "@playwright/test";

/** Senha temporária do seed e a senha que os testes definem no primeiro acesso (valores só de teste). */
export const SENHA_TEMPORARIA = "Atlas-Dev-2026";
export const SENHA_E2E = "E2e-Senha-12345";

export const ADMIN = { email: "admin@atlas.test", senha: "admin" };

/** As páginas do Next hidratam depois de carregar; espera antes de clicar. */
export async function irPara(page: Page, caminho: string) {
  await page.goto(caminho);
  await page.waitForLoadState("networkidle");
}

async function enviarLogin(page: Page, email: string, senha: string) {
  await irPara(page, "/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(senha);
  await page.getByRole("button", { name: "Entrar" }).click();
}

export async function entrarComoAdmin(page: Page) {
  await enviarLogin(page, ADMIN.email, ADMIN.senha);
  await expect(page.getByRole("heading", { name: "Início", level: 1 })).toBeVisible();
}

/** Conclui o primeiro acesso (nova senha + aceite do termo) a partir da tela de primeiro acesso. */
export async function concluirPrimeiroAcesso(page: Page) {
  await expect(page.getByRole("heading", { name: "Primeiro acesso" })).toBeVisible();
  await page.getByLabel("Senha temporária", { exact: true }).fill(SENHA_TEMPORARIA);
  await page.getByLabel("Nova senha (mínimo de 10 caracteres)", { exact: true }).fill(SENHA_E2E);
  await page.getByLabel("Confirme a nova senha", { exact: true }).fill(SENHA_E2E);
  await page.getByLabel("Li e aceito o termo de uso e privacidade.").check();
  await page.getByRole("button", { name: "Concluir e entrar" }).click();
  await expect(page.getByRole("heading", { name: "Início", level: 1 })).toBeVisible();
}

/**
 * Entra como um residente do seed. Se a conta ainda estiver no primeiro acesso, faz a troca de senha;
 * se já foi feita (em um teste anterior desta execução), entra com a senha dos testes.
 */
export async function entrarComoResidente(page: Page, email: string) {
  await enviarLogin(page, email, SENHA_E2E);
  const entrou = await page
    .getByRole("heading", { name: "Início", level: 1 })
    .waitFor({ timeout: 4000 })
    .then(() => true)
    .catch(() => false);
  if (entrou) return;

  await enviarLogin(page, email, SENHA_TEMPORARIA);
  await concluirPrimeiroAcesso(page);
}

/** Data de hoje (America/Sao_Paulo) somada de `dias`, como aaaa-mm-dd. */
export function dataEm(dias: number): string {
  const base = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) + "T00:00:00Z");
  base.setUTCDate(base.getUTCDate() + dias);
  return base.toISOString().slice(0, 10);
}

export function formatoBr(data: string): string {
  const [a, m, d] = data.split("-");
  return `${d}/${m}/${a}`;
}

/**
 * Rótulo do residente do seed na lista de escolha da escala de `mes` (aaaa-mm): o ano é o que ele
 * terá naquele mês (a residência vira em 01/03). Ex.: "Residente R1 1 (R2)" num mês do ciclo seguinte.
 */
export function rotuloNoMes(ano: "R1" | "R2", numero: number, mes: string): string {
  const ciclo = (iso: string) => Number(iso.slice(0, 4)) - (Number(iso.slice(5, 7)) >= 3 ? 0 : 1);
  const avanco = ciclo(`${mes}-01`) - ciclo(dataEm(0));
  const anos = ["R1", "R2", "R3"];
  const noMes = anos[anos.indexOf(ano) + avanco];
  if (!noMes) throw new Error(`O ${ano} ${numero} já terá concluído a residência em ${mes}.`);
  return `Residente ${ano} ${numero} (${noMes})`;
}
