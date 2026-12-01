import { expect, test } from "@playwright/test";
import { dataEm, entrarComoAdmin, entrarComoResidente, irPara } from "./ajudantes";
import { isoParaBr } from "../../src/lib/datas";

/** Mês sem dados de demonstração nem dos outros testes: quatro meses à frente de hoje. */
function mesAlvo() {
  const hoje = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) + "T00:00:00Z");
  hoje.setUTCMonth(hoje.getUTCMonth() + 4, 1);
  return hoje.toISOString().slice(0, 7);
}

/** dd/mm do primeiro dia do mês com o dia da semana pedido (0 = domingo, 6 = sábado). */
function primeiroDiaDaSemana(mes: string, semana: number) {
  const d = new Date(`${mes}-01T00:00:00Z`);
  while (d.getUTCDay() !== semana) d.setUTCDate(d.getUTCDate() + 1);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${mes.slice(5)}`;
}

test("a coordenação libera um residente para editar a escala com prazo; o que ele altera entra publicado", async ({ browser }) => {
  const mes = mesAlvo();
  const dia = `12/${mes.slice(5)}`;
  const admin = await (await browser.newContext()).newPage();
  const liberado = await (await browser.newContext()).newPage();
  const afetado = await (await browser.newContext()).newPage();
  const outro = await (await browser.newContext()).newPage();

  // 1) Coordenação libera o Residente R2 2 até daqui a 10 dias.
  await entrarComoAdmin(admin);
  await irPara(admin, "/admin/usuarios");
  const linha = admin.getByRole("row").filter({ hasText: "Residente R2 2" });
  await linha.getByLabel("Mais ações: Residente R2 2").click();
  await linha.getByRole("button", { name: "Liberar edição da escala" }).click();
  const janela = admin.getByRole("dialog", { name: "Liberar edição da escala" });
  await janela.getByLabel("Vale até (inclusive)").fill(isoParaBr(dataEm(10)));
  await janela.getByRole("button", { name: "Liberar" }).click();
  await expect(admin.getByText(`Liberado para editar a escala até ${isoParaBr(dataEm(10))}.`)).toBeVisible();
  await expect(linha.getByText(/Edita a escala até/)).toBeVisible();

  // 2) O residente liberado edita o plantão noturno; não publica o mês nem mexe no rodízio.
  await entrarComoResidente(liberado, "r2.2@atlas.test");
  await irPara(liberado, `/escalas/mes?mes=${mes}`);
  await expect(liberado.getByText(/A coordenação liberou você para editar/)).toBeVisible();
  await expect(liberado.getByRole("button", { name: "Publicar escala do mês" })).toHaveCount(0);
  await liberado.getByRole("button", { name: `Adicionar residente em Noturno 19h–22h em ${dia}` }).click();
  await liberado.getByLabel(`Escolher residente para Noturno 19h–22h em ${dia}`).selectOption({ label: "Residente R3 1 (R3)" });
  await liberado.getByRole("button", { name: `Confirmar residente em Noturno 19h–22h em ${dia}` }).click();
  const linhaDia = (p: typeof liberado) => p.getByRole("row").filter({ has: p.getByRole("rowheader", { name: new RegExp(`^${dia}`) }) });
  await expect(linhaDia(liberado)).toContainText("Residente R3 1");
  await expect(linhaDia(liberado).getByText("(rascunho)")).toHaveCount(0);

  // Folga de meio período: entra só na coluna 7h–13h; tirada dali, some.
  await liberado.getByRole("button", { name: `Adicionar residente em Folga 7h–13h em ${dia}` }).click();
  await liberado.getByLabel(`Escolher residente para Folga 7h–13h em ${dia}`).selectOption({ label: "Residente R1 2 (R1)" });
  await liberado.getByRole("button", { name: `Confirmar residente em Folga 7h–13h em ${dia}` }).click();
  await expect(liberado.getByRole("button", { name: `Remover Residente R1 2 de Folga 7h–13h em ${dia}` })).toBeVisible();
  await expect(liberado.getByRole("button", { name: `Remover Residente R1 2 de Folga 13h–19h em ${dia}` })).toHaveCount(0);
  await liberado.getByRole("button", { name: `Remover Residente R1 2 de Folga 7h–13h em ${dia}` }).click();
  await expect(liberado.getByRole("button", { name: `Remover Residente R1 2 de Folga 7h–13h em ${dia}` })).toHaveCount(0);

  // Rotina de sábado: escalada em 7h–13h; no domingo não há onde escalar.
  const sabado = primeiroDiaDaSemana(mes, 6);
  const domingo = primeiroDiaDaSemana(mes, 0);
  await liberado.getByRole("button", { name: `Adicionar residente em Rotina 7h–13h em ${sabado}` }).click();
  await liberado.getByLabel(`Escolher residente para Rotina 7h–13h em ${sabado}`).selectOption({ label: "Residente R3 1 (R3)" });
  await liberado.getByRole("button", { name: `Confirmar residente em Rotina 7h–13h em ${sabado}` }).click();
  await expect(liberado.getByRole("button", { name: `Remover Residente R3 1 de Rotina 7h–13h em ${sabado}` })).toBeVisible();
  await expect(liberado.getByRole("button", { name: new RegExp(`em ${domingo}$`) })).toHaveCount(0);

  await irPara(liberado, "/escalas/rodizio");
  await expect(liberado.getByRole("button", { name: /Adicionar estágio|Novo período/ })).toHaveCount(0);

  // 3) Publicado na hora: o residente afetado vê e é avisado; outro residente vê, mas não edita.
  await entrarComoResidente(afetado, "r3.1@atlas.test");
  await irPara(afetado, `/escalas/mes?mes=${mes}`);
  await expect(linhaDia(afetado)).toContainText("Residente R3 1");
  await afetado.getByRole("button", { name: /Notificações/ }).first().click();
  await expect(afetado.getByText(/Residente R2 2 escalou você em .*(escala do noturno)/)).toBeVisible();

  await entrarComoResidente(outro, "r1.2@atlas.test");
  await irPara(outro, `/escalas/mes?mes=${mes}`);
  await expect(linhaDia(outro)).toContainText("Residente R3 1");
  await expect(outro.getByRole("button", { name: /Adicionar residente/ })).toHaveCount(0);

  // 4) A coordenação encerra antes do prazo: a edição some na hora.
  await irPara(admin, "/admin/usuarios");
  await linha.getByLabel("Mais ações: Residente R2 2").click();
  await linha.getByRole("button", { name: "Liberação da escala" }).click();
  await admin.getByRole("dialog", { name: "Liberar edição da escala" }).getByRole("button", { name: "Encerrar liberação" }).click();
  await expect(admin.getByText("Liberação encerrada.")).toBeVisible();
  await irPara(liberado, `/escalas/mes?mes=${mes}`);
  await expect(liberado.getByText(/A coordenação liberou você para editar/)).toHaveCount(0);
  await expect(liberado.getByRole("button", { name: /Adicionar residente/ })).toHaveCount(0);
});
