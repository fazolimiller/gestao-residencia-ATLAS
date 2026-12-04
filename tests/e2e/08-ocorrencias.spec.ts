import { expect, test } from "@playwright/test";
import { dataEm, entrarComoAdmin, entrarComoResidente, irPara } from "./ajudantes";
import { isoParaBr } from "../../src/lib/datas";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const PNG_COM_NOME_DE_PDF = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test("ocorrência: residente envia com anexo; sigilo para a pessoa envolvida e para outros; coordenação responde uma vez", async ({ browser }) => {
  const ctxAutor = await browser.newContext();
  const ctxEnvolvido = await browser.newContext();
  const ctxOutro = await browser.newContext();
  const ctxAdmin = await browser.newContext();
  const autor = await ctxAutor.newPage();
  const envolvido = await ctxEnvolvido.newPage();
  const outro = await ctxOutro.newPage();
  const admin = await ctxAdmin.newPage();
  const relato = "Comentários depreciativos sobre a equipe durante a indução anestésica.";

  await entrarComoResidente(autor, "r1.5@atlas.test");
  await irPara(autor, "/desempenho/ocorrencias");
  await expect(autor.getByText("Sigiloso: visível só para quem enviou e para a coordenação.")).toBeVisible();
  await autor.getByRole("link", { name: "Nova ocorrência" }).click();
  await expect(autor.getByRole("heading", { name: "Nova ocorrência", level: 1 })).toBeVisible();

  await autor.getByLabel("Pessoa envolvida").selectOption({ label: "Preceptor Três (Preceptor)" });
  await autor.getByLabel("Outras pessoas relacionadas (opcional)").fill("Circulante da sala 2");
  await autor.getByLabel("Data do ocorrido").fill(isoParaBr(dataEm(-1)));
  await autor.getByLabel("Local").fill("Centro cirúrgico, sala 2");
  await autor.getByLabel("Relato breve do ocorrido").fill(relato);

  // Arquivo com conteúdo que não é PDF é recusado, mesmo com o nome .pdf.
  await autor.getByLabel("Anexos (opcional)").setInputFiles({ name: "foto.pdf", mimeType: "application/pdf", buffer: PNG_COM_NOME_DE_PDF });
  await autor.getByRole("button", { name: "Enviar à coordenação" }).click();
  await expect(autor.getByText("foto.pdf: o conteúdo não corresponde a um PDF.")).toBeVisible();

  await autor.getByLabel("Anexos (opcional)").setInputFiles({ name: "relato-assinado.pdf", mimeType: "application/pdf", buffer: PDF });
  await autor.getByRole("button", { name: "Enviar à coordenação" }).click();
  await expect(autor.getByRole("heading", { name: /^Ocorrência OC-\d{4}-\d{3,}$/, level: 1 })).toBeVisible();
  await expect(autor.getByText(/Ocorrência enviada à coordenação com o protocolo OC-/)).toBeVisible();
  const url = autor.url().replace(/\?.*$/, "");
  const protocolo = (await autor.getByRole("heading", { level: 1 }).textContent())!.replace("Ocorrência ", "").trim();
  const linkAnexo = await autor.getByRole("link", { name: /relato-assinado\.pdf/ }).getAttribute("href");
  expect((await autor.request.get(linkAnexo!)).status()).toBe(200);

  // A pessoa envolvida e outros residentes não veem a ocorrência nem o anexo.
  await entrarComoResidente(envolvido, "preceptor3@atlas.test");
  await envolvido.goto(url);
  await expect(envolvido.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  expect((await envolvido.request.get(linkAnexo!)).status()).toBe(404);
  await irPara(envolvido, "/desempenho/ocorrencias?situacao=todas");
  await expect(envolvido.getByText(protocolo)).toHaveCount(0);
  await entrarComoResidente(outro, "r1.6@atlas.test");
  await outro.goto(url);
  await expect(outro.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();

  // Coordenação: atalho no Início, aviso no sino (sem o conteúdo), leitura e resposta única.
  await entrarComoAdmin(admin);
  await expect(admin.getByRole("link", { name: /Ocorrências.*aguardando resposta/ })).toBeVisible();
  await admin.getByRole("button", { name: /Notificações/ }).first().click();
  await expect(admin.getByText(`Nova ocorrência ${protocolo} aguardando resposta.`)).toBeVisible();
  await irPara(admin, "/desempenho/ocorrencias");
  await admin.getByRole("link", { name: new RegExp(protocolo) }).click();
  await expect(admin.getByText("Residente R1 5 (Residente)")).toBeVisible();
  await expect(admin.getByText(relato)).toBeVisible();
  expect((await admin.request.get(linkAnexo!)).headers()["content-type"]).toContain("application/pdf");
  await admin.getByLabel("Resposta a quem enviou").fill("Recebemos o relato e vamos conversar com o preceptor.");
  await admin.getByRole("button", { name: "Enviar resposta e fechar" }).click();
  await expect(admin.getByText("Respondida por Administrador de Teste")).toBeVisible();
  await expect(admin.getByLabel("Resposta a quem enviou")).toHaveCount(0);

  // Quem enviou vê a resposta com o nome do coordenador; não há réplica nem cancelamento depois da resposta.
  await irPara(autor, url);
  await expect(autor.getByText("Recebemos o relato e vamos conversar com o preceptor.")).toBeVisible();
  await expect(autor.getByText("Respondida por Administrador de Teste")).toBeVisible();
  await expect(autor.getByRole("button", { name: "Cancelar ocorrência" })).toHaveCount(0);
  await autor.getByRole("button", { name: /Notificações/ }).first().click();
  await expect(autor.getByText(`Sua ocorrência ${protocolo} foi respondida pela coordenação.`)).toBeVisible();

  await ctxAutor.close();
  await ctxEnvolvido.close();
  await ctxOutro.close();
  await ctxAdmin.close();
});

test("ocorrência: quem enviou pode cancelar antes da resposta; a coordenação não envia ocorrências", async ({ browser }) => {
  const ctxAutor = await browser.newContext();
  const ctxAdmin = await browser.newContext();
  const autor = await ctxAutor.newPage();
  const admin = await ctxAdmin.newPage();

  await entrarComoResidente(autor, "preceptor1@atlas.test");
  await irPara(autor, "/desempenho/ocorrencias/nova");
  await autor.getByLabel("Pessoa envolvida").selectOption({ label: "Residente R2 3 (R2)" });
  await autor.getByLabel("Data do ocorrido").fill(isoParaBr(dataEm(0)));
  await autor.getByLabel("Local").fill("Ambulatório de avaliação pré-anestésica");
  await autor.getByLabel("Relato breve do ocorrido").fill("Prontuário preenchido de forma incompleta repetidas vezes.");
  await autor.getByRole("button", { name: "Enviar à coordenação" }).click();
  await expect(autor.getByText(/Ocorrência enviada à coordenação/)).toBeVisible();

  await autor.getByRole("button", { name: "Cancelar ocorrência" }).click();
  await autor.getByRole("dialog").getByRole("button", { name: "Cancelar ocorrência" }).click();
  await expect(autor.getByText(/Cancelada por quem enviou em/)).toBeVisible();

  await entrarComoAdmin(admin);
  await irPara(admin, "/desempenho/ocorrencias");
  await expect(admin.getByRole("link", { name: "Nova ocorrência" })).toHaveCount(0);
  await admin.goto("/desempenho/ocorrencias/nova");
  await expect(admin).toHaveURL(/acesso=negado/);

  await ctxAutor.close();
  await ctxAdmin.close();
});

test("ocorrência anônima e sem pessoa envolvida: a coordenação não vê o nome e só identifica com justificativa", async ({ browser }) => {
  const ctxAutor = await browser.newContext();
  const ctxAdmin = await browser.newContext();
  const autor = await ctxAutor.newPage();
  const admin = await ctxAdmin.newPage();
  const relato = "Falta frequente de material de via aérea difícil na sala de recuperação.";

  await entrarComoResidente(autor, "r3.4@atlas.test");
  await irPara(autor, "/desempenho/ocorrencias/nova");
  // Sem escolher pessoa envolvida, marcando anônima.
  await autor.getByLabel("Data do ocorrido").fill(isoParaBr(dataEm(-2)));
  await autor.getByLabel("Local").fill("Sala de recuperação pós-anestésica");
  await autor.getByLabel("Relato breve do ocorrido").fill(relato);
  await autor.getByLabel("Enviar de forma anônima").check();
  await autor.getByRole("button", { name: "Enviar à coordenação" }).click();
  await expect(autor.getByText(/Ocorrência enviada à coordenação/)).toBeVisible();
  await expect(autor.getByText("Nenhuma pessoa indicada")).toBeVisible();
  await expect(autor.getByText("Você, de forma anônima (a coordenação não vê o seu nome)")).toBeVisible();
  const url = autor.url().replace(/\?.*$/, "");
  const protocolo = (await autor.getByRole("heading", { level: 1 }).textContent())!.replace("Ocorrência ", "").trim();

  // Coordenação: na lista e na ocorrência aparece "Anônima", sem o nome de quem enviou.
  await entrarComoAdmin(admin);
  await irPara(admin, "/desempenho/ocorrencias?situacao=OPEN");
  const linha = admin.getByRole("row").filter({ hasText: protocolo });
  await expect(linha).toContainText("Anônima");
  await expect(linha).toContainText("Nenhuma");
  await expect(linha).not.toContainText("Residente R3 4");
  await irPara(admin, url);
  await expect(admin.getByText(relato)).toBeVisible();
  await expect(admin.getByText("Residente R3 4")).toHaveCount(0);

  // Identificar exige justificativa; com ela, o nome aparece e o acesso vai para a auditoria.
  await admin.getByRole("button", { name: "Identificar autor" }).click();
  await admin.getByRole("button", { name: "Confirmar e identificar" }).click();
  await expect(admin.getByRole("alert").filter({ hasText: "pelo menos 10 caracteres" })).toBeVisible();
  await admin.getByLabel(/Justificativa para identificar o autor/).fill("Apuração de situação grave pela COREME.");
  await admin.getByRole("button", { name: "Confirmar e identificar" }).click();
  await expect(admin.getByRole("status").filter({ hasText: "Residente R3 4" })).toBeVisible();
  await irPara(admin, "/admin/auditoria");
  await expect(admin.getByText("Autor de ocorrência anônima identificado").first()).toBeVisible();

  // A coordenação responde; quem enviou (anônimo) recebe a resposta.
  await irPara(admin, url);
  await admin.getByLabel("Resposta a quem enviou").fill("Material reposto e conferência diária combinada com a enfermagem.");
  await admin.getByRole("button", { name: "Enviar resposta e fechar" }).click();
  await expect(admin.getByText(/Respondida por/)).toBeVisible();
  await irPara(autor, url);
  await expect(autor.getByText("Material reposto e conferência diária combinada com a enfermagem.")).toBeVisible();

  await ctxAutor.close();
  await ctxAdmin.close();
});
