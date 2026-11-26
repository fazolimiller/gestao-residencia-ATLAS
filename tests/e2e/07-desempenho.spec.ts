import { expect, test, type Page } from "@playwright/test";
import { dataEm, entrarComoAdmin, entrarComoResidente, irPara } from "./ajudantes";
import { isoParaBr } from "../../src/lib/datas";
import { periodoDoQuadrimestre, quadrimestreDaData, rotuloAnoResidencia } from "../../src/lib/desempenho/regras";

function menuDesempenho(page: Page) {
  return page.getByRole("navigation", { name: "Principal" });
}

/** Item do menu pelo nome exato, esteja ele pronto (link) ou "Em breve" (desabilitado). */
function item(page: Page, nome: string) {
  return menuDesempenho(page)
    .locator('a, [aria-disabled="true"]')
    .filter({ hasText: new RegExp(`^${nome}\\s*(Em breve)?$`) });
}

test("coordenação cria quadrimestres de anos seguintes, recusa duplicado e salva os parâmetros", async ({ page }) => {
  await entrarComoAdmin(page);
  await irPara(page, "/desempenho");
  await expect(page).toHaveURL(/\/desempenho\/historico$/);
  await irPara(page, "/desempenho/configuracoes");
  await expect(page.getByRole("heading", { name: "Quadrimestres", level: 1 })).toBeVisible();

  // Só o ano atual e os cinco seguintes são oferecidos (sem anos anteriores).
  const atual = quadrimestreDaData(dataEm(0)).anoInicio;
  const proximo = atual + 1;
  const anos = page.getByLabel("Ano da residência", { exact: true });
  await expect(anos.locator("option").first()).toHaveText(rotuloAnoResidencia(atual));
  await expect(anos.locator("option").last()).toHaveText(rotuloAnoResidencia(atual + 5));
  await expect(anos.locator("option")).toHaveCount(6);

  await anos.selectOption(String(proximo));
  await page.getByLabel("Quadrimestre", { exact: true }).selectOption("todos");
  await page.getByRole("button", { name: "Criar" }).click();
  await expect(page.getByText(`3 quadrimestres de ${rotuloAnoResidencia(proximo)} criados.`)).toBeVisible();
  await expect(page.getByRole("heading", { name: `Ano da residência ${rotuloAnoResidencia(proximo)}` })).toBeVisible();
  const terceiro = periodoDoQuadrimestre(proximo, 3);
  await expect(page.getByText(`${isoParaBr(terceiro.inicio)} a ${isoParaBr(terceiro.fim)}`)).toBeVisible();

  await page.getByLabel("Quadrimestre", { exact: true }).selectOption("2");
  await page.getByRole("button", { name: "Criar" }).click();
  await expect(page.getByText(`O 2º Quadrimestre de ${rotuloAnoResidencia(proximo)} já existe.`)).toBeVisible();

  await page.getByLabel("Nota mínima de aprovação (0 a 10)").fill("10,5");
  await page.getByRole("button", { name: "Salvar parâmetros" }).click();
  await expect(page.getByText("Informe a nota mínima entre 0 e 10")).toBeVisible();
  await page.getByLabel("Nota mínima de aprovação (0 a 10)").fill("7");
  await page.getByRole("button", { name: "Salvar parâmetros" }).click();
  await expect(page.getByText("Parâmetros salvos.")).toBeVisible();
});

test("menu Desempenho por perfil; só a coordenação acessa os quadrimestres", async ({ browser }) => {
  const ctxResidente = await browser.newContext();
  const ctxPreceptor = await browser.newContext();
  const residente = await ctxResidente.newPage();
  const preceptor = await ctxPreceptor.newPage();

  // Residente: Histórico, Feedback e Ocorrências; não vê Avaliação, Avaliação Prática nem Quadrimestres.
  await entrarComoResidente(residente, "me2.1@atlas.test");
  await menuDesempenho(residente).getByRole("button", { name: "Desempenho" }).click();
  await expect(item(residente, "Histórico")).toBeVisible();
  await expect(menuDesempenho(residente).getByRole("link", { name: "Histórico" })).toBeVisible();
  await expect(item(residente, "Feedback")).toBeVisible();
  await expect(item(residente, "Ocorrências")).toBeVisible();
  await expect(item(residente, "Avaliação")).toHaveCount(0);
  await expect(item(residente, "Avaliação Prática")).toHaveCount(0);
  await expect(item(residente, "Quadrimestres")).toHaveCount(0);
  await residente.goto("/desempenho/configuracoes");
  await expect(residente).toHaveURL(/acesso=negado/);

  // Preceptor: Avaliação, Feedback e Ocorrências; não vê o Histórico (notas de ninguém).
  await entrarComoResidente(preceptor, "preceptor3@atlas.test");
  await menuDesempenho(preceptor).getByRole("button", { name: "Desempenho" }).click();
  await expect(item(preceptor, "Avaliação")).toBeVisible();
  await expect(item(preceptor, "Feedback")).toBeVisible();
  await expect(item(preceptor, "Histórico")).toHaveCount(0);
  await expect(item(preceptor, "Avaliação Prática")).toHaveCount(0);
  await preceptor.goto("/desempenho/configuracoes");
  await expect(preceptor).toHaveURL(/acesso=negado/);

  await ctxResidente.close();
  await ctxPreceptor.close();
});

test("coordenação lança notas; residente vê só as próprias, com destaque abaixo de 7; preceptor não vê notas", async ({ browser }) => {
  const ctxAdmin = await browser.newContext();
  const ctxResidente = await browser.newContext();
  const ctxPreceptor = await browser.newContext();
  const admin = await ctxAdmin.newPage();
  const residente = await ctxResidente.newPage();
  const preceptor = await ctxPreceptor.newPage();

  await entrarComoAdmin(admin);
  await irPara(admin, "/desempenho/historico/lancar");
  await expect(admin.getByRole("heading", { name: "Lançar notas", level: 1 })).toBeVisible();

  const campo = (rotulo: string) => admin.getByLabel(`${rotulo} de Residente ME1 4`, { exact: true });
  // Nota inválida é recusada, com o nome do residente.
  await campo("Prova do Coordenador").fill("11");
  await admin.getByRole("button", { name: "Salvar notas" }).click();
  await expect(admin.getByText("Residente ME1 4: Prova do Coordenador deve ser uma nota de 0 a 10")).toBeVisible();

  await campo("Prova do Coordenador").fill("8");
  await campo("Prova da SBA").fill("5");
  await campo("Prática").fill("7,5");
  await campo("Ético-profissional").fill("9");
  await admin.getByRole("button", { name: "Salvar notas" }).click();
  await expect(admin.getByText("Notas de 1 residente salvas.")).toBeVisible();

  // A coordenação vê o histórico do residente escolhido.
  await irPara(admin, "/desempenho/historico");
  await admin.getByRole("navigation", { name: "Residentes" }).getByRole("link", { name: "Residente ME1 4" }).click();
  await expect(admin.getByRole("heading", { name: /Residente ME1 4/ })).toBeVisible();

  // O quadrimestre com notas não pode ser excluído.
  const atual = quadrimestreDaData(dataEm(0));
  await irPara(admin, "/desempenho/configuracoes");
  const anoAtual = admin.getByRole("region", { name: `Ano da residência ${rotuloAnoResidencia(atual.anoInicio)}` });
  await anoAtual.getByRole("listitem").nth(atual.numero - 1).getByRole("button", { name: "Excluir" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Excluir" }).click();
  await expect(admin.getByText("Há notas lançadas neste quadrimestre. Ele não pode ser excluído.")).toBeVisible();

  // Residente: vê as próprias notas (Teórica 6,50 abaixo do mínimo) e não acessa o lançamento.
  await entrarComoResidente(residente, "me1.4@atlas.test");
  await irPara(residente, "/desempenho/historico?aba=ME1");
  const tabela = residente.getByRole("table");
  const linha = tabela.getByRole("row", { name: new RegExp(`^${atual.numero}º Quadrimestre`) });
  await expect(linha).toContainText("6,50 (abaixo da nota mínima)");
  await expect(linha).toContainText("7,50");
  await expect(linha).toContainText("9,00");
  await residente.goto("/desempenho/historico/lancar");
  await expect(residente).toHaveURL(/acesso=negado/);

  // Preceptor não vê notas de ninguém.
  await entrarComoResidente(preceptor, "preceptor2@atlas.test");
  await preceptor.goto("/desempenho/historico");
  await expect(preceptor).toHaveURL(/acesso=negado/);
  await preceptor.goto("/desempenho/historico/lancar");
  await expect(preceptor).toHaveURL(/acesso=negado/);

  await ctxAdmin.close();
  await ctxResidente.close();
  await ctxPreceptor.close();
});

test("formulários versionados: coordenação edita o rascunho, publica a versão 2 e a versão 1 fica só para leitura", async ({ browser }) => {
  const ctxAdmin = await browser.newContext();
  const ctxPreceptor = await browser.newContext();
  const admin = await ctxAdmin.newPage();
  const preceptor = await ctxPreceptor.newPage();

  await entrarComoAdmin(admin);
  await irPara(admin, "/desempenho/formularios");
  const avaliacao = admin.getByRole("region", { name: "Avaliação" });
  await expect(avaliacao.getByText("Versão 1 em uso")).toBeVisible();
  await avaliacao.getByRole("link", { name: /Editar/ }).click();
  await expect(admin.getByRole("heading", { name: "Editar Avaliação", level: 1 })).toBeVisible();

  // Pré-visualização mostra os seis pontos e o aviso fixo.
  const previa = admin.getByRole("region", { name: /Pré-visualização/ });
  await expect(previa.getByRole("group", { name: "6. Comportamento ético e integração com a equipe" })).toBeVisible();
  await expect(previa.getByText("Só você e a coordenação veem a sua avaliação.")).toBeVisible();

  // Título repetido é recusado.
  await admin.getByRole("button", { name: "Adicionar pergunta" }).click();
  await admin.getByLabel("Título da pergunta 7", { exact: true }).fill("Responsabilidade");
  await admin.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(admin.getByText("Há perguntas com o mesmo título.")).toBeVisible();

  await admin.getByLabel("Título da pergunta 7", { exact: true }).fill("Postura no centro cirúrgico");
  await admin.getByLabel("Descrição da pergunta 7 (opcional)").fill("Organização da sala.\nCuidado com o paciente.");
  await expect(previa.getByRole("group", { name: "7. Postura no centro cirúrgico" })).toBeVisible();
  await admin.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(admin.getByText("Rascunho da versão 2 salvo.")).toBeVisible();

  await irPara(admin, "/desempenho/formularios");
  await expect(avaliacao.getByText("Rascunho da versão 2 ainda não publicado")).toBeVisible();
  await expect(avaliacao.getByText("Versão 1 em uso")).toBeVisible();

  await avaliacao.getByRole("link", { name: /Continuar edição/ }).click();
  await admin.getByRole("button", { name: "Publicar versão 2" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Publicar versão 2" }).click();
  await irPara(admin, "/desempenho/formularios");
  await expect(avaliacao.getByText("Versão 2 em uso")).toBeVisible();
  await expect(avaliacao.getByText("Postura no centro cirúrgico")).toBeVisible();

  // A versão 1 continua disponível, só para leitura.
  await avaliacao.getByText("Versões anteriores (1)").click();
  await avaliacao.getByRole("link", { name: "Versão 1" }).click();
  await expect(admin.getByRole("heading", { name: "Avaliação · versão 1", level: 1 })).toBeVisible();
  await expect(admin.getByText("Postura no centro cirúrgico")).toHaveCount(0);
  await expect(admin.getByRole("button", { name: "Salvar rascunho" })).toHaveCount(0);

  // Só a coordenação edita formulários.
  await entrarComoResidente(preceptor, "preceptor1@atlas.test");
  await preceptor.goto("/desempenho/formularios");
  await expect(preceptor).toHaveURL(/acesso=negado/);
  await preceptor.goto("/desempenho/formularios/feedback");
  await expect(preceptor).toHaveURL(/acesso=negado/);

  await ctxAdmin.close();
  await ctxPreceptor.close();
});
