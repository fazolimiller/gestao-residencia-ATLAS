import { expect, test } from "@playwright/test";
import { dataEm, entrarComoAdmin, entrarComoResidente, formatoBr, irPara } from "./ajudantes";

const PDF_MINIMO = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

test("trabalho científico: residente cria e atualiza, colega só baixa, coordenação conduz as etapas e exclui", async ({ browser }) => {
  const titulo = "Analgesia multimodal em cirurgia bariátrica (teste automático)";

  const ctxAutor = await browser.newContext();
  const ctxColega = await browser.newContext();
  const ctxAdmin = await browser.newContext();
  const autor = await ctxAutor.newPage();
  const colega = await ctxColega.newPage();
  const admin = await ctxAdmin.newPage();

  // 1) O residente cria o trabalho e vira o autor e responsável; orientador e participantes ficam com a coordenação.
  await entrarComoResidente(autor, "r2.2@atlas.test");
  await irPara(autor, "/cientifico/trabalhos/novo");
  await autor.getByLabel("Título").fill(titulo);
  await autor.getByLabel("Tipo de estudo").selectOption("CASE_SERIES");
  await expect(autor.getByLabel("Orientador")).toHaveCount(0);
  await expect(autor.getByText("Colaboradores (opcional)")).toHaveCount(0);
  await autor.getByRole("button", { name: "Criar trabalho" }).click();
  await expect(autor).toHaveURL(/\/cientifico\/trabalhos\/[a-z0-9]+$/);
  await expect(autor.getByRole("heading", { name: titulo, level: 1 })).toBeVisible();
  // Equipe: o autor é o responsável (com o ano) e ainda não há orientador.
  const equipe = autor.getByRole("region", { name: "Equipe" });
  await expect(equipe.getByRole("listitem").filter({ hasText: "Responsável" })).toContainText("Residente R2 2");
  await expect(equipe.getByRole("listitem").filter({ hasText: "Responsável" })).toContainText("R2");
  await expect(equipe.getByRole("listitem").filter({ hasText: "Orientador" })).toHaveCount(0);
  await expect(autor.getByText("Editar equipe", { exact: false })).toHaveCount(0);
  const urlTrabalho = autor.url();

  // 2) O residente acompanha as etapas, mas não conclui nem avança: isso é da coordenação e do orientador.
  await expect(autor.getByRole("button", { name: "Planejamento: em andamento" })).toBeVisible();
  await expect(autor.getByRole("button", { name: "Concluir etapa" })).toHaveCount(0);
  await expect(autor.getByRole("button", { name: "Não se aplica" })).toHaveCount(0);
  await expect(autor.getByText("A coordenação e o orientador concluem as etapas")).toBeVisible();

  // 4) Dados do CEP preenchidos pelo próprio residente.
  await autor.getByText("Atualizar dados do CEP").click();
  await autor.getByLabel("Número do protocolo (CAAE)").fill("11111111.1.1111.1111");
  await autor.getByLabel("Resultado").selectOption("SUBMITTED");
  await autor.getByRole("button", { name: "Salvar dados do CEP" }).click();
  await expect(autor.getByText("Dados do CEP salvos.")).toBeVisible();

  // 5) Envio de arquivo (o título padrão é o nome do arquivo).
  await autor.getByText("Enviar arquivo ou link").click();
  await autor.locator('input[type="file"]').first().setInputFiles({ name: "protocolo.pdf", mimeType: "application/pdf", buffer: PDF_MINIMO });
  await autor.getByRole("button", { name: "Enviar documento" }).click();
  await expect(autor.getByText("Documento enviado.")).toBeVisible();
  await expect(autor.getByText(/protocolo\.pdf/)).toBeVisible();

  // 5b) Produção registrada já com o arquivo anexado.
  await autor.getByText("Registrar nova produção").click();
  await autor.getByLabel("Título do trabalho apresentado ou publicado").fill("Pôster de analgesia (teste automático)");
  await autor.getByLabel("Nome do evento").fill("Congresso fictício de anestesiologia");
  await autor.getByLabel(/^Arquivo \(opcional/).setInputFiles({ name: "poster.pdf", mimeType: "application/pdf", buffer: PDF_MINIMO });
  await autor.getByRole("button", { name: "Registrar produção" }).click();
  await expect(autor.getByText("Produção registrada.")).toBeVisible();
  const producao = autor.getByRole("article").filter({ hasText: "Pôster de analgesia (teste automático)" });
  await expect(producao.getByText(/poster\.pdf/)).toBeVisible();
  await expect(producao.getByRole("button", { name: "Anexar arquivo" })).toBeVisible();

  // 6) Arquivo com macro é recusado.
  await autor.locator('input[type="file"]').first().setInputFiles({ name: "planilha.xlsm", mimeType: "application/vnd.ms-excel.sheet.macroEnabled.12", buffer: Buffer.from("x") });
  await autor.getByRole("button", { name: "Enviar documento" }).click();
  await expect(autor.getByText("Arquivos com macros não são aceitos.", { exact: false })).toBeVisible();

  // 7) Colega que não participa vê tudo e baixa o arquivo, mas não edita.
  await entrarComoResidente(colega, "r1.4@atlas.test");
  await irPara(colega, urlTrabalho);
  await expect(colega.getByRole("heading", { name: titulo, level: 1 })).toBeVisible();
  await expect(colega.getByText("Editar dados do trabalho")).toHaveCount(0);
  await expect(colega.getByText("Enviar arquivo ou link")).toHaveCount(0);
  await expect(colega.getByRole("button", { name: "Concluir etapa" })).toHaveCount(0);
  const baixar = colega.getByRole("link", { name: /Baixar protocolo/ });
  await expect(baixar).toBeVisible();
  const resposta = await colega.request.get((await baixar.getAttribute("href"))!);
  expect(resposta.status()).toBe(200);
  expect(resposta.headers()["content-disposition"]).toContain("attachment");
  expect((await resposta.body()).toString().startsWith("%PDF")).toBe(true);

  // 8) Sem login não baixa.
  const anonimo = await browser.newContext();
  const semLogin = await anonimo.request.get(new URL((await baixar.getAttribute("href"))!, urlTrabalho).toString(), { maxRedirects: 0 });
  expect([307, 308, 401, 403, 302]).toContain(semLogin.status());
  await anonimo.close();

  // 8b) Só a coordenação inclui o orientador.
  await entrarComoAdmin(admin);
  await irPara(admin, urlTrabalho);
  await admin.getByText("Editar equipe", { exact: false }).click();
  await admin.getByLabel("Orientador").selectOption({ label: "Preceptor Um (Preceptor)" });
  await admin.getByRole("button", { name: "Salvar equipe" }).click();
  await expect(admin.getByText("Equipe atualizada.")).toBeVisible();

  // 8c) A coordenação conclui a etapa atual (a próxima passa a "em andamento") e marca "não se aplica".
  await admin.getByRole("button", { name: "Concluir etapa" }).click();
  await expect(admin.getByText("Etapa atualizada.")).toBeVisible();
  await expect(admin.getByRole("button", { name: "Planejamento: concluída" })).toBeVisible();
  await expect(admin.getByRole("button", { name: "Elaboração do projeto: em andamento" })).toBeVisible();
  await admin.getByRole("button", { name: /^Coleta de dados:/ }).click();
  await admin.getByRole("button", { name: "Não se aplica" }).click();
  await expect(admin.getByRole("button", { name: "Coleta de dados: não se aplica" })).toBeVisible();

  // 9) Só a coordenação exclui o trabalho (com confirmação) e ele some da lista.
  await expect(colega.getByText("Zona da coordenação")).toHaveCount(0);
  await irPara(admin, urlTrabalho);
  await admin.getByRole("button", { name: "Excluir trabalho" }).click();
  const dialogo = admin.getByRole("dialog", { name: "Excluir o trabalho?" });
  await expect(dialogo).toContainText("não pode ser desfeita");
  await dialogo.getByRole("button", { name: "Excluir trabalho" }).click();
  await expect(admin).toHaveURL(/\/cientifico\/trabalhos$/);
  await expect(admin.getByText(titulo)).toHaveCount(0);
  const depois = await colega.request.get((await baixar.getAttribute("href"))!);
  expect(depois.status()).toBe(404);

  await ctxAutor.close();
  await ctxColega.close();
  await ctxAdmin.close();
});

test("Biblioteca: preceptor envia e só apaga o que ele mesmo enviou; residente só baixa", async ({ browser }) => {
  const ctxPreceptor = await browser.newContext();
  const ctxResidente = await browser.newContext();
  const preceptor = await ctxPreceptor.newPage();
  const residente = await ctxResidente.newPage();

  await entrarComoResidente(preceptor, "preceptor2@atlas.test");
  await irPara(preceptor, "/cientifico/biblioteca");
  await expect(preceptor.getByRole("heading", { name: "Biblioteca", level: 1 })).toBeVisible();

  // O documento de exemplo é de outro preceptor: pode abrir, mas não tem o menu de editar/apagar.
  const doOutro = preceptor.getByRole("row").filter({ hasText: "Guia de escrita de relato de caso" });
  await expect(doOutro.getByRole("link", { name: /Abrir link/ })).toBeVisible();
  await expect(doOutro.getByLabel(/Mais ações/)).toHaveCount(0);

  // Envia um link para a pasta atual pelo painel; ao enviar, o painel fecha e o link aparece na tabela.
  await preceptor.getByRole("button", { name: "Enviar documento para esta pasta" }).click();
  let painel = preceptor.getByRole("dialog", { name: /Enviar para/ });
  await painel.getByLabel("Título (opcional", { exact: false }).fill("Checklist de revisão (teste automático)");
  await painel.getByLabel("Link externo", { exact: false }).check();
  await painel.getByLabel("Link (https://...)").fill("https://exemplo.test/checklist");
  await painel.getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(painel).toBeHidden();
  await expect(preceptor.getByRole("row").filter({ hasText: "Checklist de revisão (teste automático)" })).toBeVisible();

  // Link que não é https é recusado (o painel fica aberto com o erro).
  await preceptor.getByRole("button", { name: "Enviar documento para esta pasta" }).click();
  painel = preceptor.getByRole("dialog", { name: /Enviar para/ });
  await painel.getByLabel("Link externo", { exact: false }).check();
  await painel.getByLabel("Link (https://...)").fill("http://exemplo.test/inseguro");
  await painel.getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(painel.getByText("O link precisa começar com https://")).toBeVisible();
  await painel.getByRole("button", { name: "Fechar" }).click();

  // Residente vê e abre, mas não envia, não edita, não apaga e não gerencia pastas.
  await entrarComoResidente(residente, "r1.5@atlas.test");
  await irPara(residente, "/cientifico/biblioteca");
  const proprio = residente.getByRole("row").filter({ hasText: "Checklist de revisão (teste automático)" });
  await expect(proprio.getByRole("link", { name: /Abrir link/ })).toBeVisible();
  await expect(residente.getByRole("button", { name: "Enviar documento para esta pasta" })).toHaveCount(0);
  await expect(residente.getByLabel(/Mais ações/)).toHaveCount(0);
  await expect(residente.getByText("Nova pasta na raiz")).toHaveCount(0);

  // A busca acha o documento em toda a Biblioteca.
  await residente.getByLabel("Buscar em toda a Biblioteca").fill("checklist de revisão");
  await residente.getByLabel("Buscar em toda a Biblioteca").press("Enter");
  await expect(residente.getByText(/1 resultado para/)).toBeVisible();

  // O preceptor apaga o que ele mesmo enviou (menu ⋯ da linha).
  await irPara(preceptor, "/cientifico/biblioteca");
  const meu = preceptor.getByRole("row").filter({ hasText: "Checklist de revisão (teste automático)" });
  await meu.getByLabel(/Mais ações/).click();
  await meu.getByRole("button", { name: "Apagar" }).click();
  await preceptor.getByRole("dialog", { name: "Apagar o documento?" }).getByRole("button", { name: "Apagar" }).click();
  await expect(preceptor.getByText("Checklist de revisão (teste automático)")).toHaveCount(0);

  await ctxPreceptor.close();
  await ctxResidente.close();
});

test("Modelos é uma pasta da Biblioteca com setinha; coordenação cria subpasta, e o residente não acessa os relatórios", async ({ browser }) => {
  const ctxAdmin = await browser.newContext();
  const ctxResidente = await browser.newContext();
  const admin = await ctxAdmin.newPage();
  const residente = await ctxResidente.newPage();

  await entrarComoAdmin(admin);
  await irPara(admin, "/cientifico/biblioteca?pasta=pasta-modelos");
  const menuPastas = admin.getByRole("navigation", { name: "Pastas" });
  // Recolhida por padrão: abre com a setinha.
  await expect(menuPastas.getByRole("link", { name: /^TCLE/ })).toHaveCount(0);
  await menuPastas.getByRole("button", { name: "Abrir subpastas de Modelos" }).click();
  await menuPastas.getByRole("link", { name: /^TCLE/ }).click();
  await expect(admin.getByRole("heading", { name: "TCLE", level: 2 })).toBeVisible();
  // Menu "⋯ Pasta" da coordenação: nova subpasta numa janela.
  await admin.getByText("Pasta", { exact: true }).click();
  await admin.getByRole("button", { name: "Nova subpasta" }).click();
  const janela = admin.getByRole("dialog", { name: /Nova subpasta/ });
  await janela.getByLabel("Nome da pasta").fill("TCLE pediátrico (teste)");
  await janela.getByRole("button", { name: "Criar subpasta" }).click();
  await expect(janela).toBeHidden();
  await expect(admin.getByRole("link", { name: /TCLE pediátrico \(teste\)/ }).first()).toBeVisible();

  // Relatórios: só a coordenação (tela e PDF).
  await irPara(admin, "/cientifico/relatorios");
  await expect(admin.getByRole("heading", { name: "Relatórios do Científico", level: 1 })).toBeVisible();
  const pdf = await admin.request.get("/cientifico/relatorios/pdf");
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");

  await entrarComoResidente(residente, "r1.6@atlas.test");
  await residente.goto("/cientifico/relatorios");
  await expect(residente).toHaveURL(/acesso=negado/);
  expect((await residente.request.get("/cientifico/relatorios/pdf")).status()).toBe(403);
  await expect(residente.getByRole("link", { name: "Relatórios" })).toHaveCount(0);

  await ctxAdmin.close();
  await ctxResidente.close();
});

test("prazo vencido aparece no Início e no sino de todos os participantes; só coordenação e orientador conduzem etapas e prazos", async ({ browser }) => {
  const ctxResp = await browser.newContext();
  const ctxColab = await browser.newContext();
  const ctxFora = await browser.newContext();
  const ctxOrientador = await browser.newContext();
  const resp = await ctxResp.newPage();
  const colab = await ctxColab.newPage();
  const fora = await ctxFora.newPage();
  const orientador = await ctxOrientador.newPage();

  // Trabalho de exemplo do seed: etapa "Aguardando aprovação" com data prevista vencida
  // (responsável r2.1, orientador preceptor1, colaborador r1.1).
  await entrarComoResidente(colab, "r1.1@atlas.test");
  await expect(colab.getByText("Prazos vencidos (1)")).toBeVisible();
  await expect(colab.getByRole("link", { name: /Etapa "Aguardando aprovação" atrasada/ })).toBeVisible();

  // Quem não participa do trabalho não vê o prazo.
  await entrarComoResidente(fora, "r1.6@atlas.test");
  await expect(fora.getByText(/Prazos vencidos/)).toHaveCount(0);

  // O responsável vê no Início e no sino.
  await entrarComoResidente(resp, "r2.1@atlas.test");
  await expect(resp.getByText("Prazos vencidos (1)")).toBeVisible();
  await resp.getByRole("button", { name: /Notificações/ }).click();
  const painel = resp.getByRole("region", { name: "Lista de notificações" });
  await expect(painel.getByText("Pendências (1)")).toBeVisible();
  await painel.getByRole("link", { name: /Aguardando aprovação/ }).click();
  await expect(resp.getByRole("heading", { name: /Bloqueio do plano eretor/, level: 1 })).toBeVisible();

  // O residente responsável não conclui etapas nem define prazos.
  const urlTrabalho = resp.url();
  await resp.getByRole("button", { name: /^Aguardando aprovação:/ }).click();
  await expect(resp.getByRole("button", { name: "Concluir etapa" })).toHaveCount(0);
  await expect(resp.getByRole("button", { name: "Salvar data" })).toHaveCount(0);
  await resp.getByText("Editar dados do trabalho").click();
  await expect(resp.getByLabel("Prazo previsto (opcional)")).toHaveCount(0);

  // O orientador conclui a etapa, e o aviso some para todos.
  await entrarComoResidente(orientador, "preceptor1@atlas.test");
  await irPara(orientador, urlTrabalho);
  await orientador.getByRole("button", { name: /^Aguardando aprovação:/ }).click();
  await orientador.getByRole("button", { name: "Concluir etapa" }).click();
  await expect(orientador.getByText("Etapa atualizada.")).toBeVisible();
  await irPara(resp, "/");
  await expect(resp.getByText(/Prazos vencidos/)).toHaveCount(0);
  await irPara(colab, "/");
  await expect(colab.getByText(/Prazos vencidos/)).toHaveCount(0);

  await ctxResp.close();
  await ctxColab.close();
  await ctxFora.close();
  await ctxOrientador.close();
});

test("coordenação define a data prevista da etapa com o botão Salvar data", async ({ page }) => {
  await entrarComoAdmin(page);
  await irPara(page, "/cientifico/trabalhos");
  await page.getByRole("link", { name: /Incidência de náuseas/ }).first().click();
  await expect(page.getByRole("button", { name: "Salvar data" })).toBeDisabled();
  await page.getByLabel("Data prevista da etapa").fill("31/12/2030");
  await page.getByRole("button", { name: "Salvar data" }).click();
  await expect(page.getByText("Data salva.")).toBeVisible();
  await expect(page.getByText("Data prevista:").locator("xpath=following-sibling::dd")).toHaveText("31/12/2030");
});

test("prazo nos próximos 30 dias aparece nos avisos do Início só para os residentes do trabalho", async ({ browser }) => {
  const ctxAdmin = await browser.newContext();
  const ctxColab = await browser.newContext();
  const ctxOrientador = await browser.newContext();
  const admin = await ctxAdmin.newPage();
  const colab = await ctxColab.newPage();
  const orientador = await ctxOrientador.newPage();

  // A coordenação põe a etapa "Redação" do trabalho de exemplo para daqui a 10 dias.
  await entrarComoAdmin(admin);
  await irPara(admin, "/cientifico/trabalhos");
  await admin.getByRole("link", { name: /Bloqueio do plano eretor/ }).first().click();
  await admin.getByRole("button", { name: /^Redação:/ }).click();
  await admin.getByLabel("Data prevista da etapa").fill(formatoBr(dataEm(10)));
  await admin.getByRole("button", { name: "Salvar data" }).click();
  await expect(admin.getByText("Data salva.")).toBeVisible();

  // O residente colaborador vê o aviso no Início, com a data e quantos dias faltam.
  await entrarComoResidente(colab, "r1.1@atlas.test");
  await expect(colab.getByText("Prazos próximos (1)")).toBeVisible();
  await expect(
    colab.getByRole("link", { name: `Etapa "Redação" prevista para ${formatoBr(dataEm(10))} (faltam 10 dias): Bloqueio do plano eretor da espinha e dor crônica pós-toracotomia` }),
  ).toBeVisible();

  // Orientador (preceptor) e coordenação não recebem este aviso.
  await entrarComoResidente(orientador, "preceptor1@atlas.test");
  await expect(orientador.getByText(/Prazos próximos/)).toHaveCount(0);
  await irPara(admin, "/");
  await expect(admin.getByText(/Prazos próximos/)).toHaveCount(0);

  await ctxAdmin.close();
  await ctxColab.close();
  await ctxOrientador.close();
});
