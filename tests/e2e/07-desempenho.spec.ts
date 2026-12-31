import { expect, test, type Page } from "@playwright/test";
import { dataEm, entrarComoAdmin, entrarComoResidente, irPara } from "./ajudantes";
import { isoParaBr } from "../../src/lib/datas";
import {
  periodoDoQuadrimestre,
  quadrimestreDaData,
  rotuloAnoResidencia,
  semestreDaData,
} from "../../src/lib/desempenho/regras";
import { Client } from "pg";

const URL_BANCO_E2E = "postgresql://atlas:atlas_dev_local@localhost:5432/atlas_e2e";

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

  // Prática provisória: começa ligada; desliga e liga de novo.
  for (const acao of ["Desligar", "Ligar"]) {
    await page.getByRole("button", { name: `${acao} a Prática provisória` }).click();
    await page.getByRole("dialog").getByRole("button", { name: acao }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await expect(page.getByRole("button", { name: "Desligar a Prática provisória" })).toBeVisible();
});

test("menu Desempenho por perfil; só a coordenação acessa os quadrimestres", async ({ browser }) => {
  const ctxResidente = await browser.newContext();
  const ctxPreceptor = await browser.newContext();
  const residente = await ctxResidente.newPage();
  const preceptor = await ctxPreceptor.newPage();

  // Residente: Histórico, Feedback e Ocorrências; não vê Avaliação, Avaliação Prática nem Quadrimestres.
  await entrarComoResidente(residente, "r2.1@atlas.test");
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

  const campo = (rotulo: string) => admin.getByLabel(`${rotulo} de Residente R1 4`, { exact: true });
  // Nota inválida é recusada, com o nome do residente.
  await campo("Prova do Coordenador").fill("11");
  await admin.getByRole("button", { name: "Salvar notas" }).click();
  await expect(admin.getByText("Residente R1 4: Prova do Coordenador deve ser uma nota de 0 a 10")).toBeVisible();

  await campo("Prova do Coordenador").fill("8");
  await campo("Prova da SBA").fill("5");
  await campo("Prática").fill("7,5");
  await campo("Ético-profissional").fill("9");
  await admin.getByRole("button", { name: "Salvar notas" }).click();
  await expect(admin.getByText("Notas de 1 residente salvas.")).toBeVisible();

  // A coordenação vê a turma (com a nota abaixo do mínimo sinalizada) e abre o histórico do residente.
  await irPara(admin, "/desempenho/historico");
  const naTurma = admin.getByRole("row").filter({ hasText: "Residente R1 4" });
  await expect(naTurma).toContainText("Abaixo do mínimo");
  await naTurma.getByRole("link", { name: "Residente R1 4" }).click();
  await expect(admin.getByRole("heading", { name: /Residente R1 4/ })).toBeVisible();
  await expect(admin.getByRole("img", { name: /Notas por quadrimestre/ })).toBeVisible();

  // O quadrimestre com notas não pode ser excluído.
  const atual = quadrimestreDaData(dataEm(0));
  await irPara(admin, "/desempenho/configuracoes");
  const anoAtual = admin.getByRole("region", { name: `Ano da residência ${rotuloAnoResidencia(atual.anoInicio)}` });
  await anoAtual.getByRole("listitem").nth(atual.numero - 1).getByRole("button", { name: "Excluir" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Excluir" }).click();
  await expect(admin.getByText("Há notas lançadas neste quadrimestre. Ele não pode ser excluído.")).toBeVisible();

  // Residente: vê as próprias notas (Teórica 6,50 abaixo do mínimo) e não acessa o lançamento.
  await entrarComoResidente(residente, "r1.4@atlas.test");
  await irPara(residente, "/desempenho/historico?aba=R1");
  const tabela = residente.getByRole("table");
  const linha = tabela.getByRole("row", { name: new RegExp(`^${atual.numero}º Quadrimestre`) });
  await expect(linha).toContainText("6,50 (abaixo da nota mínima)");
  await expect(linha).toContainText("7,50");
  await expect(linha).toContainText("9,00");

  // Recuperação da Teórica: primeiro só marcada (pendente), depois com a nota, que substitui a inicial.
  await irPara(admin, "/desempenho/historico/lancar");
  const recuperacao = admin.getByLabel("Recuperação em Teórica de Residente R1 4", { exact: true });
  await recuperacao.check();
  await admin.getByRole("button", { name: "Salvar notas" }).click();
  await expect(admin.getByText("Notas de 1 residente salvas.")).toBeVisible();
  await residente.reload();
  await expect(linha).toContainText("recuperação pendente");
  await irPara(admin, "/desempenho/historico/lancar");
  await expect(recuperacao).toBeChecked();
  await admin.getByLabel("Nota da recuperação em Teórica de Residente R1 4", { exact: true }).fill("8,25");
  await admin.getByRole("button", { name: "Salvar notas" }).click();
  await expect(admin.getByText("Notas de 1 residente salvas.")).toBeVisible();
  await residente.reload();
  // O residente vê as duas notas; vale a da recuperação.
  await expect(linha).toContainText(/8,25\s*Inicial 6,50/);
  await expect(linha).toContainText("Recuperação 8,25");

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

  // Pré-visualização mostra as duas seções, cada pergunta com o "o que observar" e o aviso fixo.
  const previa = admin.getByRole("region", { name: /Pré-visualização/ });
  await expect(previa.getByRole("heading", { name: "Avaliação psicomotora" })).toBeVisible();
  const comportamental = previa.getByRole("region", { name: "Avaliação comportamental" });
  await expect(comportamental.getByRole("group", { name: "6. Ética e profissionalismo" })).toBeVisible();
  await expect(comportamental.getByRole("group", { name: "6. Ética e profissionalismo" })).toContainText(
    "Respeita o Código de Ética",
  );
  await expect(comportamental.getByRole("group", { name: "6. Ética e profissionalismo" }).getByRole("radio")).toHaveCount(10);
  await expect(previa.getByText(/Atenção: o residente avaliado terá acesso a este comentário na íntegra/)).toBeVisible();

  // Título repetido é recusado.
  await admin.getByRole("button", { name: "Adicionar pergunta" }).click();
  await admin.getByLabel("Título da pergunta 9", { exact: true }).fill("Postura de aprendizado");
  await admin.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(admin.getByText("Há perguntas com o mesmo título.")).toBeVisible();

  await admin.getByLabel("Título da pergunta 9", { exact: true }).fill("Postura no centro cirúrgico");
  await admin.getByLabel("Descrição da pergunta 9 (opcional)").fill("Organização da sala.\nCuidado com o paciente.");
  // A pergunta nova começa na seção da última.
  await expect(admin.getByLabel("Seção da pergunta 9 (opcional)")).toHaveValue("Avaliação comportamental");
  await expect(comportamental.getByRole("group", { name: "9. Postura no centro cirúrgico" })).toBeVisible();
  await admin.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(admin.getByText("Rascunho da versão 2 salvo.")).toBeVisible();

  await irPara(admin, "/desempenho/formularios");
  await expect(avaliacao.getByText("Rascunho da versão 2 ainda não publicado")).toBeVisible();
  await expect(avaliacao.getByText("Versão 1 em uso")).toBeVisible();

  await avaliacao.getByRole("link", { name: /Continuar edição/ }).click();
  await admin.getByRole("button", { name: "Publicar versão 2" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Publicar versão 2" }).click();
  await expect(admin.getByRole("dialog")).toHaveCount(0);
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

type Periodo = "Quadrimestre" | "Semestre";

/** Cartão de um período (no ano escolhido): quadrimestre na Avaliação, semestre no Feedback. */
function cartao(page: Page, numero: number, periodo: Periodo = "Quadrimestre") {
  return page.getByRole("region", { name: `${numero}º ${periodo}`, exact: true });
}

/** Abre a rodada no cartão do período, com o prazo informado (aaaa-mm-dd). */
async function abrirNoCartao(page: Page, numero: number, prazo: string, periodo: Periodo = "Quadrimestre") {
  const c = cartao(page, numero, periodo);
  await c.getByRole("button", { name: /^Abrir (Avaliação|Feedback)/ }).click();
  await c.getByLabel("Prazo para responder").fill(isoParaBr(prazo));
  await c.getByRole("button", { name: "Confirmar abertura" }).click();
  await expect(c.getByRole("link", { name: /^Acompanhar/ })).toBeVisible();
}

/** Abre, em "Para você responder", a lista de uma rodada (ex.: "3º Quadrimestre · 2026/2027"). */
async function abrirParaResponder(page: Page, rotulo: string) {
  await page.getByRole("region", { name: "Para você responder" }).getByRole("link", { name: new RegExp(rotulo) }).click();
  await expect(page.getByRole("heading", { level: 1, name: new RegExp(rotulo.replace(" · ", " de ")) })).toBeVisible();
}

/** Linha de um residente na lista "Avaliar residentes". */
function linhaResidente(page: Page, nome: string) {
  return page.getByRole("main").getByRole("listitem").filter({ has: page.getByText(nome, { exact: true }) });
}

/** Marca a mesma nota em todas as perguntas do formulário (1 a 10 na Avaliação, 1 a 5 no Feedback). */
async function marcarTodas(page: Page, nota: number) {
  const grupos = page.getByRole("main").getByRole("group");
  const total = await grupos.count();
  for (let i = 0; i < total; i++) {
    await grupos.nth(i).getByRole("radio", { name: new RegExp(`^${nota}(\\D|$)`) }).check();
  }
}

test("Avaliação: coordenação abre, staff avalia (ou não avalia), coordenação finaliza e publica a nota Ético-profissional", async ({ browser }) => {
  const ctxAdmin = await browser.newContext();
  const ctxPreceptor = await browser.newContext();
  const ctxResidente = await browser.newContext();
  const admin = await ctxAdmin.newPage();
  const preceptor = await ctxPreceptor.newPage();
  const residente = await ctxResidente.newPage();
  const atual = quadrimestreDaData(dataEm(0));
  const rotuloAtual = `${atual.numero}º Quadrimestre · ${rotuloAnoResidencia(atual.anoInicio)}`;

  // Coordenação abre a Avaliação do quadrimestre atual.
  await entrarComoAdmin(admin);
  await irPara(admin, "/desempenho/avaliacao");
  await abrirNoCartao(admin, atual.numero, dataEm(7));

  // Preceptor avalia um residente e opta por não avaliar outro.
  await entrarComoResidente(preceptor, "preceptor3@atlas.test");
  await irPara(preceptor, "/desempenho/avaliacao");
  await abrirParaResponder(preceptor, rotuloAtual);
  const listaPreceptor = preceptor.url();
  await linhaResidente(preceptor, "Residente R2 2").getByRole("link", { name: "Avaliar Residente R2 2" }).click();
  await expect(preceptor.getByRole("heading", { name: "Residente R2 2", level: 1 })).toBeVisible();
  await expect(preceptor.getByText(/Atenção: o residente avaliado terá acesso a este comentário na íntegra/)).toBeVisible();
  await marcarTodas(preceptor, 8);
  await preceptor.getByRole("group", { name: /^1\. / }).getByRole("radio", { name: /^5(\D|$)/ }).check();
  await preceptor.getByLabel("Comentário (opcional)").fill("Muito pontual.");
  await preceptor.getByRole("button", { name: "Salvar avaliação" }).click();
  await expect(preceptor.getByText("Avaliação salva.")).toBeVisible();

  await irPara(preceptor, listaPreceptor);
  await expect(linhaResidente(preceptor, "Residente R2 2")).toContainText("Avaliado");
  // "Não avaliar" direto na lista (com confirmação).
  await linhaResidente(preceptor, "Residente R2 3").getByRole("button", { name: "Não avaliar Residente R2 3" }).click();
  await preceptor.getByRole("dialog").getByRole("button", { name: "Não avaliar" }).click();
  await expect(preceptor.getByRole("dialog")).toHaveCount(0);
  await expect(linhaResidente(preceptor, "Residente R2 3")).toContainText("Não avaliado");

  // Coordenação também avalia o residente (peso 10), finaliza e publica.
  await irPara(admin, "/desempenho/avaliacao");
  await abrirParaResponder(admin, rotuloAtual);
  await linhaResidente(admin, "Residente R2 2").getByRole("link", { name: "Avaliar Residente R2 2" }).click();
  await expect(admin.getByRole("heading", { name: "Residente R2 2", level: 1 })).toBeVisible();
  await marcarTodas(admin, 9);
  await admin.getByRole("button", { name: "Salvar avaliação" }).click();
  await expect(admin.getByText("Avaliação salva.")).toBeVisible();

  await irPara(admin, "/desempenho/avaliacao");
  await cartao(admin, atual.numero).getByRole("link", { name: /^Acompanhar/ }).click();
  await expect(admin.getByRole("heading", { name: `Avaliação · ${atual.numero}º Quadrimestre de ${rotuloAnoResidencia(atual.anoInicio)}` })).toBeVisible();
  // A avaliação da coordenação já entra aprovada; a do preceptor aguarda julgamento.
  await expect(admin.getByRole("link", { name: "Aguardando (1)" })).toHaveAttribute("aria-current", "page");
  const doPreceptor = admin.getByRole("article").filter({ hasText: "Muito pontual." });
  await expect(doPreceptor).toContainText("Residente R2 2");
  await admin.getByRole("button", { name: "Finalizar agora" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Finalizar agora" }).click();
  // Publicar só depois de julgar tudo.
  await expect(admin.getByText(/Falta julgar 1 avaliação/)).toBeVisible();
  await expect(admin.getByRole("button", { name: "Publicar no Histórico" })).toHaveCount(0);
  await admin.getByRole("button", { name: /^Aprovar 1 aguardando/ }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Aprovar 1 aguardando" }).click();
  await expect(admin.getByRole("button", { name: "Publicar no Histórico" })).toBeVisible();

  // Nota = média ponderada das notas de 1 a 10: (8 × 1 + 9 × 10) / 11 = 8,909 → 8,91.
  const linha = admin.getByRole("region", { name: "Ético-profissional", exact: true }).getByRole("row", { name: /Residente R2 2/ });
  await expect(linha).toContainText("8,91");
  // Prática provisória, só as 4 perguntas psicomotoras: (7,25 × 1 + 9 × 10) / 11 = 8,84.
  const linhaPratica = admin.getByRole("region", { name: /^Prática \(provisória/ }).getByRole("row", { name: /Residente R2 2/ });
  await expect(linhaPratica).toContainText("8,84");
  // Ajuste exige justificativa.
  await admin.getByLabel("Nota final de Residente R2 2").fill("9,5");
  await admin.getByLabel("Justificativa do ajuste de Residente R2 2").fill("Participação excepcional no plantão.");
  await admin.getByRole("button", { name: "Publicar no Histórico" }).click();
  await expect(admin.getByText(/publicadas no Histórico, com 1 ajuste\(s\) registrado\(s\) na auditoria/)).toBeVisible();

  // Residente vê a nota Ético-profissional no Histórico; não acessa a Avaliação.
  await entrarComoResidente(residente, "r2.2@atlas.test");
  await irPara(residente, "/desempenho/historico?aba=R2");
  await expect(
    residente.getByRole("table").getByRole("row", { name: new RegExp(`^${atual.numero}º Quadrimestre`) }),
  ).toContainText("9,50");
  // Também vê a média de cada pergunta (8 e 9 → 8,50) e o comentário na íntegra, sem saber quem avaliou.
  const suas = residente.getByRole("region", { name: "Suas avaliações" });
  await expect(suas).toContainText("2 avaliações recebidas");
  await expect(suas).toContainText("8,50");
  await expect(suas).toContainText("Muito pontual.");
  await expect(suas).toContainText("Nota Prática (provisória): 8,84");
  await expect(suas).toContainText("Nota Ético-profissional: 9,50");
  await expect(residente.getByText(/A Prática vem das perguntas psicomotoras/)).toBeVisible();
  await expect(suas).not.toContainText("Preceptor Três");
  // E foi avisado no sino quando a coordenação publicou.
  await residente.getByRole("button", { name: /Notificações/ }).first().click();
  await expect(residente.getByText(/A Avaliação do .* foi concluída/)).toBeVisible();
  await residente.goto("/desempenho/avaliacao");
  await expect(residente).toHaveURL(/acesso=negado/);

  // Prática alterada à mão: publicar de novo a mantém, a menos que a coordenação marque para substituir.
  const resultado = admin.url();
  await irPara(admin, "/desempenho/historico/lancar");
  await admin.getByLabel("Prática de Residente R2 2", { exact: true }).fill("6");
  await admin.getByRole("button", { name: "Salvar notas" }).click();
  await expect(admin.getByText("Notas de 1 residente salvas.")).toBeVisible();
  await irPara(admin, resultado);
  const substituir = admin.getByRole("checkbox", { name: /Substituir a Prática 6,00 já lançada de Residente R2 2/ });
  await expect(substituir).not.toBeChecked();
  await admin.getByRole("button", { name: "Publicar novamente no Histórico" }).click();
  await expect(admin.getByText(/1 nota\(s\) Prática já lançada\(s\) foram mantidas/)).toBeVisible();
  const linhaHistorico = residente.getByRole("table").getByRole("row", { name: new RegExp(`^${atual.numero}º Quadrimestre`) });
  await irPara(residente, "/desempenho/historico?aba=R2");
  await expect(linhaHistorico).toContainText("6,00");
  await irPara(admin, resultado);
  await substituir.check();
  await admin.getByRole("button", { name: "Publicar novamente no Histórico" }).click();
  await expect(admin.getByText(/^Notas Prática e Ético-profissional de .* publicadas/)).toBeVisible();
  await irPara(residente, "/desempenho/historico?aba=R2");
  await expect(linhaHistorico).toContainText("8,84");

  // Quadrimestres mostra a Avaliação finalizada.
  await irPara(admin, "/desempenho/configuracoes");
  await expect(admin.getByRole("region", { name: rotuloAtual })).toContainText("Finalizado");

  // Excluir a Avaliação (menu "Mais ações", com confirmação) apaga também a nota que ela publicou.
  await irPara(admin, "/desempenho/avaliacao");
  const c = cartao(admin, atual.numero);
  await expect(c).toContainText("Notas publicadas em");
  await c.getByLabel(/^Mais ações/).click();
  await c.getByRole("button", { name: "Excluir Avaliação" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Excluir Avaliação" }).click();
  await expect(c.getByRole("button", { name: /^Abrir Avaliação/ })).toBeVisible();
  await irPara(residente, "/desempenho/historico?aba=R2");
  await expect(
    residente.getByRole("table").getByRole("row", { name: new RegExp(`^${atual.numero}º Quadrimestre`) }),
  ).not.toContainText(/9,50|8,84|8,91/);
  await irPara(admin, "/admin/auditoria");
  await expect(admin.getByText("rodada.excluida").first()).toBeVisible();

  await ctxAdmin.close();
  await ctxPreceptor.close();
  await ctxResidente.close();
});

test("Avaliação: lista mostra a média anterior do avaliador; Manter copia só a média; Salvar e ir para o próximo", async ({ browser }) => {
  const ctxAdmin = await browser.newContext();
  const ctxPreceptor = await browser.newContext();
  const admin = await ctxAdmin.newPage();
  const preceptor = await ctxPreceptor.newPage();
  const atual = quadrimestreDaData(dataEm(0));
  const rotuloAtual = `${atual.numero}º Quadrimestre · ${rotuloAnoResidencia(atual.anoInicio)}`;

  await entrarComoAdmin(admin);
  await irPara(admin, "/desempenho/avaliacao");
  await abrirNoCartao(admin, atual.numero, dataEm(7));

  // O seed tem a Avaliação do 2º quadrimestre de 2026/2027, em que o Preceptor Um avaliou os R1.
  await entrarComoResidente(preceptor, "preceptor1@atlas.test");
  await irPara(preceptor, "/desempenho/avaliacao");
  await abrirParaResponder(preceptor, rotuloAtual);
  const lista = preceptor.url();
  const r1 = linhaResidente(preceptor, "Residente R1 1");
  // Notas do seed para o R1 1: 8, 9, 10, 5, 6, 7, 8, 9 → média 7,75.
  await expect(r1).toContainText("Sua avaliação anterior: 7,75 · 2º Quadrimestre de 2026/2027");
  await expect(linhaResidente(preceptor, "Residente R2 1")).toContainText("Sem avaliação anterior sua");
  await expect(linhaResidente(preceptor, "Residente R2 1").getByRole("button", { name: /^Manter/ })).toHaveCount(0);

  // Manter: grava só a média, num clique.
  await r1.getByRole("button", { name: "Manter a média 7,75 de Residente R1 1" }).click();
  await expect(r1).toContainText("Média mantida 7,75");
  await expect(r1.getByRole("button")).toHaveCount(0);

  // Salvar e ir para o próximo: abre o próximo pendente, sem voltar à lista.
  await linhaResidente(preceptor, "Residente R1 2").getByRole("link", { name: "Avaliar Residente R1 2" }).click();
  await expect(preceptor.getByRole("heading", { level: 1, name: "Residente R1 2" })).toBeVisible();
  await marcarTodas(preceptor, 9);
  await preceptor.getByRole("button", { name: "Salvar e ir para o próximo" }).click();
  await expect(preceptor.getByRole("status").filter({ hasText: "Avaliação de Residente R1 2 salva." })).toBeVisible();
  await expect(preceptor.getByRole("heading", { level: 1, name: "Residente R1 3" })).toBeVisible();
  // O formulário do próximo começa vazio.
  await expect(preceptor.getByRole("main").getByRole("radio", { checked: true })).toHaveCount(0);

  // A página do residente com média mantida explica que responder o formulário a substitui.
  await irPara(preceptor, lista);
  await linhaResidente(preceptor, "Residente R1 1").getByRole("link", { name: "Revisar Residente R1 1" }).click();
  await expect(preceptor.getByText("Você manteve a média 7,75 (2º Quadrimestre de 2026/2027).")).toBeVisible();

  // A coordenação vê a média mantida no resultado.
  await irPara(admin, "/desempenho/avaliacao");
  await cartao(admin, atual.numero).getByRole("link", { name: /^Acompanhar/ }).click();
  const mantida = admin.getByRole("article").filter({ hasText: "média mantida" });
  await expect(mantida).toContainText("7,75");
  await mantida.getByRole("button", { name: /^Avaliação de/ }).click();
  await expect(mantida).toContainText("Manteve a média 7,75 da avaliação do 2º Quadrimestre de 2026/2027");

  // Aprovada, a média mantida é separada pelas notas da avaliação original: 8, 9, 10, 5 e 6, 7, 8, 9.
  await mantida.getByRole("button", { name: /^Aprovar/ }).click();
  const previa = admin.getByRole("row", { name: /^Residente R1 1/ });
  await expect(previa).toContainText("8,00");
  await expect(previa).toContainText("7,50");

  // A coordenação copia as médias anteriores no lugar do preceptor: uma só e depois as de todos.
  const avaliadores = admin.locator("section").filter({ has: admin.getByRole("heading", { name: "Avaliadores" }) });
  await avaliadores.locator("summary").filter({ hasText: "de Preceptor Um" }).click();
  await avaliadores.getByRole("button", { name: /^Copiar a nota .* de Preceptor Um para Residente R1 3$/ }).click();
  await expect(admin.getByRole("button", { name: /de Preceptor Um para Residente R1 3$/ })).toHaveCount(0);
  await avaliadores.getByRole("button", { name: /^Copiar as notas anteriores de todos/ }).click();
  await admin.getByRole("dialog").getByRole("button", { name: /^Copiar de todos/ }).click();
  await expect(avaliadores.getByRole("button", { name: /^Copiar/ })).toHaveCount(0);
  // Nada foi sobrescrito, e as cópias não aguardam julgamento (só a resposta do próprio preceptor).
  await expect(admin.getByRole("link", { name: "Aguardando (1)" })).toBeVisible();
  await irPara(preceptor, lista);
  await expect(linhaResidente(preceptor, "Residente R1 1")).toContainText("Média mantida 7,75");
  await expect(linhaResidente(preceptor, "Residente R1 2")).toContainText("Avaliado");
  await expect(linhaResidente(preceptor, "Residente R1 3")).toContainText("Média copiada pela coordenação");
  await expect(linhaResidente(preceptor, "Residente R2 1")).toContainText("Pendente");

  // Limpa: exclui a rodada aberta para os testes seguintes.
  await admin.getByRole("button", { name: "Excluir Avaliação" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Excluir Avaliação" }).click();
  await expect(admin).toHaveURL(/\/desempenho\/avaliacao$/);

  await ctxAdmin.close();
  await ctxPreceptor.close();
});

test("Feedback semestral: residente responde (N/A e abertas) ou não avalia; coordenação julga e só então finaliza; preceptor vê só o aprovado", async ({ browser }) => {
  const ctxAdmin = await browser.newContext();
  const ctxResidente = await browser.newContext();
  const ctxOutro = await browser.newContext();
  const ctxPreceptor = await browser.newContext();
  const admin = await ctxAdmin.newPage();
  const residente = await ctxResidente.newPage();
  const outro = await ctxOutro.newPage();
  const preceptor = await ctxPreceptor.newPage();
  const atual = semestreDaData(dataEm(0));
  const rotuloAtual = `${atual.numero}º Semestre · ${rotuloAnoResidencia(atual.anoInicio)}`;
  const elogio = "Explica muito bem os bloqueios regionais.";
  const ofensivo = "Texto inadequado que a coordenação vai descartar.";

  await entrarComoAdmin(admin);
  await irPara(admin, "/desempenho/feedback");
  await expect(admin.getByRole("heading", { name: /Feedback nos semestres de/ })).toBeVisible();
  await abrirNoCartao(admin, atual.numero, dataEm(10), "Semestre");

  // Residente responde sobre o Preceptor Um (uma pergunta N/A e uma aberta) e não avalia o Preceptor Dois.
  // No Início, o aviso automático do Feedback leva direto ao formulário.
  await entrarComoResidente(residente, "r3.1@atlas.test");
  const avisoFeedback = residente
    .getByRole("article")
    .filter({ has: residente.getByRole("heading", { name: "Feedback ativo! Avalie seus preceptores" }) });
  await expect(avisoFeedback).toContainText(`Até ${isoParaBr(dataEm(10))}`);
  await avisoFeedback.getByRole("link", { name: "Responder o feedback" }).first().click();
  await expect(residente).toHaveURL(/\/desempenho\/feedback\/[^/]+$/);
  await irPara(residente, "/desempenho/feedback");
  await abrirParaResponder(residente, rotuloAtual);
  const listaResidente = residente.url();
  const lista = residente.getByRole("main");
  await lista.getByRole("link", { name: /Preceptor Um/ }).click();
  await expect(residente.getByRole("heading", { name: "Preceptor Um", level: 1 })).toBeVisible();
  await expect(residente.getByText("Este questionário é anônimo.").first()).toBeVisible();
  await expect(residente.getByRole("main").getByText(/anonimato|identifica/i)).toHaveCount(0);
  const grupos = residente.getByRole("main").getByRole("group");
  await expect(grupos).toHaveCount(5);
  await expect(grupos.first().getByRole("radio")).toHaveCount(6);
  await expect(grupos.first().getByRole("radio", { name: "1 Nunca" })).toBeVisible();
  await expect(grupos.first().getByRole("radio", { name: "5 Sempre" })).toBeVisible();
  await marcarTodas(residente, 4);
  await grupos.nth(1).getByRole("radio", { name: /^N\/A/ }).check();
  await residente.getByLabel(/O que este preceptor faz bem/).fill(elogio);
  await residente.getByRole("button", { name: "Enviar feedback" }).click();
  await expect(residente.getByText("Feedback enviado.")).toBeVisible();

  // Ao voltar, a resposta aparece como foi dada (N/A marcado, texto preenchido).
  await residente.reload();
  await expect(grupos.nth(1).getByRole("radio", { name: /^N\/A/ })).toBeChecked();
  await expect(residente.getByLabel(/O que este preceptor faz bem/)).toHaveValue(elogio);

  // Na lista, cada pessoa tem Avaliar e Não avaliar (com confirmação); o formulário não tem mais Não avaliar.
  await expect(residente.getByRole("button", { name: /Não avaliar/ })).toHaveCount(0);
  await irPara(residente, listaResidente);
  const linhaDois = lista.getByRole("listitem").filter({ hasText: "Preceptor Dois" });
  await expect(linhaDois.getByRole("link", { name: "Avaliar Preceptor Dois" })).toBeVisible();
  await linhaDois.getByRole("button", { name: "Não avaliar Preceptor Dois" }).click();
  const confirmar = residente.getByRole("dialog");
  await expect(confirmar).toContainText("Se mudar de ideia, você pode avaliar até o término do prazo");
  await confirmar.getByRole("button", { name: "Não avaliar" }).click();
  await expect(linhaDois).toContainText("Não avaliado");
  await expect(linhaDois.getByRole("button", { name: /Não avaliar/ })).toHaveCount(0);
  await expect(linhaDois.getByRole("link", { name: "Avaliar Preceptor Dois" })).toBeVisible();

  // Outro residente responde sobre o Preceptor Um com um texto que a coordenação vai invalidar.
  await entrarComoResidente(outro, "r3.2@atlas.test");
  await irPara(outro, "/desempenho/feedback");
  await abrirParaResponder(outro, rotuloAtual);
  await outro.getByRole("main").getByRole("link", { name: /Preceptor Um/ }).click();
  await expect(outro.getByRole("heading", { name: "Preceptor Um", level: 1 })).toBeVisible();
  await marcarTodas(outro, 1);
  await outro.getByLabel(/fazer diferente/).fill(ofensivo);
  await outro.getByRole("button", { name: "Enviar feedback" }).click();
  await expect(outro.getByText("Feedback enviado.")).toBeVisible();

  // Antes da finalização, o preceptor não vê nada deste semestre.
  await entrarComoResidente(preceptor, "preceptor1@atlas.test");
  await expect(preceptor.getByRole("complementary", { name: "Avisos" })).toBeVisible();
  await expect(preceptor.getByRole("heading", { name: "Feedback ativo! Avalie seus preceptores" })).toHaveCount(0);
  await irPara(preceptor, "/desempenho/feedback");
  await expect(preceptor.getByText(elogio)).toHaveCount(0);

  // Coordenação: não finaliza enquanto houver resposta aguardando julgamento.
  await irPara(admin, "/desempenho/feedback");
  const c = cartao(admin, atual.numero, "Semestre");
  await expect(c).toContainText("2 respostas aguardam julgamento");
  await c.getByRole("link", { name: /^Acompanhar e julgar/ }).click();
  await expect(admin).toHaveURL(/\/desempenho\/feedback\/[^/]+\/resultado$/);
  const roundUrl = admin.url();
  await expect(admin.getByRole("button", { name: "Finalizar", exact: true })).toBeDisabled();
  await expect(admin.getByText("Faltam julgar 2 respostas.", { exact: false })).toBeVisible();
  // As respostas para julgar nunca mostram quem respondeu (a lista de pendência mostra só quem falta).
  await expect(admin.getByRole("article").filter({ hasText: /Residente R3/ })).toHaveCount(0);
  await expect(admin.getByRole("button", { name: "Identificar autor" })).toHaveCount(0);

  // A lista abre em "Aguardando"; cada linha abre a resposta inteira e tem Aprovar e Invalidar.
  await expect(admin.getByRole("link", { name: "Aguardando (2)" })).toHaveAttribute("aria-current", "page");
  const respostaBoa = admin.getByRole("article").filter({ hasText: elogio });
  await respostaBoa.getByRole("button", { name: /^Resposta/ }).click();
  await expect(respostaBoa).toContainText("N/A · Não observei");
  await respostaBoa.getByRole("button", { name: /^Aprovar/ }).click();
  // Julgada, sai de "Aguardando" e aparece em "Aprovadas".
  await expect(respostaBoa).toHaveCount(0);
  await admin.getByRole("link", { name: "Aprovadas (1)" }).click();
  await expect(admin.getByRole("article").filter({ hasText: elogio })).toContainText("Aprovada");

  await admin.getByRole("link", { name: "Aguardando (1)" }).click();
  const respostaRuim = admin.getByRole("article").filter({ hasText: ofensivo });
  await respostaRuim.getByRole("button", { name: /^Invalidar/ }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Invalidar" }).click();
  await expect(admin.getByText("Nada aguardando julgamento com esses filtros.")).toBeVisible();
  await admin.getByRole("link", { name: "Invalidadas (1)" }).click();
  await expect(respostaRuim).toContainText("Invalidada");

  await admin.getByRole("button", { name: "Finalizar", exact: true }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Finalizar" }).click();
  await expect(admin.getByRole("heading", { name: "Comparativo", exact: true })).toBeVisible();
  // A invalidada continua guardada e visível para a coordenação, sem botões de julgamento.
  await admin.getByRole("link", { name: "Todas (2)" }).click();
  await expect(respostaRuim).toContainText("Invalidada");
  await expect(admin.getByRole("button", { name: /^Aprovar|^Invalidar/ })).toHaveCount(0);

  // O preceptor vê a nota geral, a de cada pergunta e só os textos aprovados, sem saber quem escreveu.
  await irPara(preceptor, "/desempenho/feedback");
  const resultado = preceptor.getByRole("region", { name: "Seu resultado" });
  await expect(resultado.getByText(elogio)).toBeVisible();
  await expect(resultado.getByText(ofensivo)).toHaveCount(0);
  await expect(resultado.getByText("Ensino e raciocínio clínico").first()).toBeVisible();
  await expect(resultado.getByText("Nota geral").first()).toBeVisible();
  await expect(preceptor.getByText(/Residente R3/)).toHaveCount(0);
  await expect(preceptor.getByText(/invalidad|aguarda/i)).toHaveCount(0);

  // Só a coordenação vê a tela de resultados e julgamento.
  await preceptor.goto(roundUrl);
  await expect(preceptor).toHaveURL(/acesso=negado/);
  await residente.goto(roundUrl);
  await expect(residente).toHaveURL(/acesso=negado/);

  // O julgamento fica na auditoria (sem o conteúdo nem o autor).
  await irPara(admin, "/admin/auditoria");
  await expect(admin.getByText("feedback.resposta_invalidada").first()).toBeVisible();

  await ctxAdmin.close();
  await ctxResidente.close();
  await ctxOutro.close();
  await ctxPreceptor.close();
});

test("aviso automático da Avaliação: a coordenação edita no quadro de avisos; aparece só a quem falta avaliar; vencido, também no sino; some ao finalizar", async ({ browser }) => {
  const ctxAdmin = await browser.newContext();
  const ctxPreceptor = await browser.newContext();
  const ctxResidente = await browser.newContext();
  const admin = await ctxAdmin.newPage();
  const preceptor = await ctxPreceptor.newPage();
  const residente = await ctxResidente.newPage();

  // Um quadrimestre do ano atual que ainda não tem Avaliação (o seed usa o 2º de 2026/2027 e os
  // testes anteriores, o atual).
  const hoje = dataEm(0);
  const atual = quadrimestreDaData(hoje);
  const alvo = ([1, 2, 3] as const)
    .map((numero) => ({ anoResidencia: atual.anoInicio, numero }))
    .find(
      (q) =>
        !(q.anoResidencia === 2026 && q.numero === 2) &&
        !(q.anoResidencia === atual.anoInicio && q.numero === atual.numero),
    )!;
  const rotulo = `${alvo.numero}º Quadrimestre de ${rotuloAnoResidencia(alvo.anoResidencia)}`;
  const titulo = "Avalie os residentes (teste automático)";

  // A coordenação edita o aviso automático pelo próprio quadro de avisos (não há botão de excluir).
  await entrarComoAdmin(admin);
  const avisoAdmin = admin.getByRole("article").filter({ has: admin.getByRole("heading", { name: "Avaliação aberta" }) });
  await expect(avisoAdmin).toContainText("Automático");
  await avisoAdmin.getByRole("button", { name: /^Editar/ }).click();
  await avisoAdmin.getByLabel("Título").fill(titulo);
  await avisoAdmin.getByLabel("Texto do botão").fill("Ir para a avaliação");
  await avisoAdmin.getByRole("button", { name: "Salvar" }).click();
  const editado = admin.getByRole("article").filter({ has: admin.getByRole("heading", { name: titulo }) });
  await expect(editado).toBeVisible();
  await expect(editado.getByRole("button", { name: "Excluir" })).toHaveCount(0);

  await irPara(admin, "/desempenho/avaliacao");
  await abrirNoCartao(admin, alvo.numero, dataEm(3));

  // Em dia: o preceptor vê o aviso fixado, com o prazo e o botão; não vai para o sino.
  await entrarComoResidente(preceptor, "preceptor2@atlas.test");
  const aviso = preceptor.getByRole("article").filter({ has: preceptor.getByRole("heading", { name: titulo }) });
  await expect(aviso).toContainText(`Até ${isoParaBr(dataEm(3))}`);
  await expect(aviso).toContainText("para você avaliar");
  await expect(aviso.getByRole("link", { name: "Ir para a avaliação" }).first()).toBeVisible();
  await expect(aviso.getByText("Automático", { exact: true })).toHaveCount(0);
  await preceptor.getByRole("button", { name: /Notificações/ }).first().click();
  await expect(preceptor.getByText(`Avaliação do ${rotulo}: prazo vencido`)).toHaveCount(0);

  // O residente não vê o aviso da Avaliação.
  await entrarComoResidente(residente, "r1.1@atlas.test");
  await expect(residente.getByRole("complementary", { name: "Avisos" })).toBeVisible();
  await expect(residente.getByRole("heading", { name: titulo })).toHaveCount(0);

  // Prazo vencido (ajustado direto no banco de testes): o aviso fica vermelho, vai também para o sino e continua aberto.
  const banco = new Client({ connectionString: URL_BANCO_E2E });
  await banco.connect();
  await banco.query(
    `UPDATE form_round SET deadline = $1::date
       WHERE kind = 'EVALUATION' AND "termId" = (SELECT id FROM academic_term WHERE "academicYear" = $2 AND number = $3)`,
    [dataEm(-1), alvo.anoResidencia, alvo.numero],
  );
  await banco.end();

  await irPara(preceptor, "/");
  await expect(aviso).toContainText(`Prazo vencido em ${isoParaBr(dataEm(-1))}`);
  await preceptor.getByRole("button", { name: /Notificações/ }).first().click();
  const noSino = preceptor.getByRole("link", { name: new RegExp(`Avaliação do ${rotulo}: prazo vencido`) }).first();
  await expect(noSino).toBeVisible();
  await noSino.click();
  await expect(preceptor).toHaveURL(/\/desempenho\/avaliacao\/[^/]+$/);
  await expect(preceptor.getByRole("heading", { level: 1, name: new RegExp(`Avaliação · ${alvo.numero}º Quadrimestre`) })).toBeVisible();

  // A coordenação finaliza: o aviso some para o preceptor e vira "publique as notas" para ela.
  await irPara(admin, "/desempenho/avaliacao");
  await cartao(admin, alvo.numero).getByRole("link", { name: /^Acompanhar/ }).click();
  await admin.getByRole("button", { name: "Finalizar agora" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Finalizar agora" }).click();
  await expect(admin.getByRole("button", { name: "Publicar no Histórico" })).toBeVisible();

  await irPara(preceptor, "/");
  await expect(preceptor.getByRole("complementary", { name: "Avisos" })).toBeVisible();
  await expect(preceptor.getByText(`Prazo vencido em ${isoParaBr(dataEm(-1))}`)).toHaveCount(0);
  await irPara(admin, "/");
  await expect(admin.getByRole("region", { name: /Prazos próximos/ })).toContainText(
    `Avaliação do ${rotulo} finalizada: julgue as avaliações pendentes e publique as notas Ético-profissional.`,
  );

  await ctxAdmin.close();
  await ctxPreceptor.close();
  await ctxResidente.close();
});

test("resultados por ano da residência e arquivamento manual pela coordenação", async ({ browser }) => {
  const ctxAdmin = await browser.newContext();
  const ctxPreceptor = await browser.newContext();
  const admin = await ctxAdmin.newPage();
  const preceptor = await ctxPreceptor.newPage();
  // Feedback fictício do seed: 1º Semestre de 2026/2027, finalizado, com respostas aprovadas sobre o Preceptor Um.
  const comentarioSeed = "Sempre disponível para tirar dúvidas durante a indução.";

  await entrarComoResidente(preceptor, "preceptor1@atlas.test");
  await irPara(preceptor, "/desempenho/feedback?ano=2026");
  const anos = preceptor.getByRole("navigation", { name: "Ano da residência" });
  await expect(anos.getByRole("link", { name: "2026/2027" })).toHaveAttribute("aria-current", "page");
  await expect(preceptor.getByRole("region", { name: /Seu resultado/ }).getByText(comentarioSeed).first()).toBeVisible();

  // Coordenação arquiva o resultado.
  await entrarComoAdmin(admin);
  await irPara(admin, "/desempenho/feedback?ano=2026");
  await cartao(admin, 1, "Semestre").getByRole("link", { name: /^Ver resultado/ }).click();
  await admin.getByRole("button", { name: "Arquivar resultados" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Arquivar resultados" }).click();
  await expect(admin.getByText(/Arquivada em/)).toBeVisible();

  // Sai das listas ativas (também do resultado do preceptor) e fica no filtro Arquivados.
  await irPara(preceptor, "/desempenho/feedback?ano=2026");
  await expect(preceptor.getByText(comentarioSeed)).toHaveCount(0);
  await preceptor.getByRole("link", { name: "Arquivados (1)" }).click();
  await expect(preceptor).toHaveURL(/arquivados=1/);
  await expect(preceptor.getByRole("region", { name: /Seu resultado/ }).getByText(comentarioSeed).first()).toBeVisible();

  // Desarquivar devolve às listas ativas; preceptor não arquiva nada.
  await expect(preceptor.getByRole("button", { name: /Arquivar|Desarquivar/ })).toHaveCount(0);
  await admin.getByRole("button", { name: "Desarquivar" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Desarquivar" }).click();
  await expect(admin.getByText(/Arquivada em/)).toHaveCount(0);
  await irPara(preceptor, "/desempenho/feedback?ano=2026");
  await expect(preceptor.getByRole("region", { name: /Seu resultado/ }).getByText(comentarioSeed).first()).toBeVisible();

  await ctxAdmin.close();
  await ctxPreceptor.close();
});

test("seletor de ano: só o ano atual e os cinco seguintes; abre Avaliação em um ano futuro", async ({ page }) => {
  const atual = quadrimestreDaData(dataEm(0)).anoInicio;
  const proximo = atual + 1;
  await entrarComoAdmin(page);
  await irPara(page, "/desempenho/avaliacao");

  const anos = page.getByRole("navigation", { name: "Ano da residência" });
  await expect(anos.getByRole("link")).toHaveCount(6);
  await expect(anos.getByRole("link").first()).toHaveText(rotuloAnoResidencia(atual));
  await expect(anos.getByRole("link").last()).toHaveText(rotuloAnoResidencia(atual + 5));
  await expect(anos.getByRole("link", { name: rotuloAnoResidencia(atual - 1) })).toHaveCount(0);

  await anos.getByRole("link", { name: rotuloAnoResidencia(proximo) }).click();
  await expect(page).toHaveURL(new RegExp(`ano=${proximo}`));
  await expect(
    page.getByRole("heading", { name: `Avaliação nos quadrimestres de ${rotuloAnoResidencia(proximo)}` }),
  ).toBeVisible();
  await abrirNoCartao(page, 1, dataEm(120));
  await irPara(page, `/desempenho/avaliacao?ano=${proximo}`);
  await expect(cartao(page, 1)).toContainText("Aberto");
  await expect(cartao(page, 2)).toContainText("Não aberto");

  // Rodada aberta de outro ano não aparece nos cartões do ano atual: vira só um aviso com link.
  await irPara(page, "/desempenho/avaliacao");
  await expect(page.getByRole("note")).toContainText(`1º Quadrimestre · ${rotuloAnoResidencia(proximo)}`);

  // O servidor recusa ano anterior, mesmo que alguém monte o pedido à mão: a opção nem aparece na tela.
  await irPara(page, `/desempenho/avaliacao?ano=${atual - 1}`);
  await expect(anos.getByRole("link", { name: rotuloAnoResidencia(atual) })).toHaveAttribute("aria-current", "page");
});

test("excluir pela tela de resultado da rodada volta para a lista", async ({ page }) => {
  const proximo = quadrimestreDaData(dataEm(0)).anoInicio + 1;
  await entrarComoAdmin(page);
  await irPara(page, `/desempenho/feedback?ano=${proximo}`);
  await abrirNoCartao(page, 2, dataEm(200), "Semestre");
  await cartao(page, 2, "Semestre").getByRole("link", { name: /^Acompanhar/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: `Feedback · 2º Semestre de ${rotuloAnoResidencia(proximo)}` })).toBeVisible();

  await page.getByRole("button", { name: "Excluir Feedback" }).click();
  const dialogo = page.getByRole("dialog");
  await expect(dialogo).toContainText("Não pode ser desfeito.");
  await dialogo.getByRole("button", { name: "Excluir Feedback" }).click();
  await expect(page).toHaveURL(/\/desempenho\/feedback$/);
  await irPara(page, `/desempenho/feedback?ano=${proximo}`);
  await expect(cartao(page, 2, "Semestre").getByRole("button", { name: /^Abrir Feedback/ })).toBeVisible();
});
