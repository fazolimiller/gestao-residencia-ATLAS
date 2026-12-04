import { describe, expect, it } from "vitest";
import { ehPerfil, podeFazer, rotaPermitidaAoEgresso, type Acao, type Perfil } from "@/lib/rbac/permissoes";
import { podeConduzirEtapas, podeEditarProjeto, podeEnviarDocumento } from "@/lib/cientifico/regras";

const TODAS: Acao[] = [
  "usuarios.gerenciar",
  "auditoria.ver",
  "configuracoes.gerenciar",
  "cadastros.gerenciar",
  "escala.gerenciar",
  "escala.ver_publicada",
  "troca.pedir",
  "troca.ver",
  "troca.responder",
  "aviso.publicar",
  "aviso.ler",
  "cientifico.ver",
  "cientifico.criar",
  "biblioteca.enviar",
  "biblioteca.gerenciar",
  "cientifico.excluir_projeto",
  "cientifico.relatorios",
  "desempenho.gerenciar",
  "desempenho.historico_proprio",
  "desempenho.avaliar",
  "desempenho.feedback_responder",
  "desempenho.feedback_proprio",
  "ocorrencia.enviar",
  "ocorrencia.responder",
  "faltas.registrar",
  "faltas.apreciar",
];

// O que só faz sentido para quem é avaliado ou relata: a coordenação não pede troca, não tem
// histórico de notas, não dá feedback e não envia ocorrências (só responde).
const SO_DE_QUEM_E_AVALIADO: Acao[] = [
  "troca.pedir",
  "desempenho.historico_proprio",
  "desempenho.feedback_responder",
  "ocorrencia.enviar",
];

function permitidas(perfil: Perfil) {
  return TODAS.filter((a) => podeFazer(perfil, a)).sort();
}

describe("matriz de permissões", () => {
  it("coordenador faz tudo, exceto o que é só de quem é avaliado (troca, histórico, feedback, ocorrência)", () => {
    expect(permitidas("COORDINATOR")).toEqual(TODAS.filter((a) => !SO_DE_QUEM_E_AVALIADO.includes(a)).sort());
  });

  it("preceptor vê escala e as trocas, lê avisos, cria trabalhos, envia à Biblioteca, avalia, vê o próprio feedback, envia ocorrências e registra faltas", () => {
    expect(permitidas("PRECEPTOR")).toEqual(
      [
        "aviso.ler",
        "biblioteca.enviar",
        "cientifico.criar",
        "cientifico.ver",
        "escala.ver_publicada",
        "troca.ver",
        "desempenho.avaliar",
        "desempenho.feedback_proprio",
        "ocorrencia.enviar",
        "faltas.registrar",
      ].sort(),
    );
  });

  it("residente vê escala, pede troca, lê avisos, cria trabalhos, vê as próprias notas, dá feedback e envia ocorrências", () => {
    expect(permitidas("RESIDENT")).toEqual(
      [
        "aviso.ler",
        "cientifico.criar",
        "cientifico.ver",
        "escala.ver_publicada",
        "troca.pedir",
        "desempenho.historico_proprio",
        "desempenho.feedback_responder",
        "ocorrencia.enviar",
      ].sort(),
    );
  });

  it("Desempenho: preceptor não vê nota de ninguém; residente não avalia nem vê feedback do staff", () => {
    // O Feedback é anônimo: não existe permissão para identificar quem respondeu, nem para a coordenação.
    for (const perfil of ["COORDINATOR", "PRECEPTOR", "RESIDENT", "GRADUATE"] as const) {
      expect(podeFazer(perfil, "desempenho.identificar_autor" as Acao)).toBe(false);
    }
    expect(podeFazer("PRECEPTOR", "desempenho.historico_proprio")).toBe(false);
    expect(podeFazer("PRECEPTOR", "desempenho.gerenciar")).toBe(false);
    expect(podeFazer("RESIDENT", "desempenho.avaliar")).toBe(false);
    expect(podeFazer("RESIDENT", "desempenho.feedback_proprio")).toBe(false);
    for (const perfil of ["PRECEPTOR", "RESIDENT"] as const) {
      expect(podeFazer(perfil, "ocorrencia.responder")).toBe(false);
    }
  });

  it("só a coordenação gerencia a Biblioteca, exclui trabalhos e vê relatórios", () => {
    for (const perfil of ["PRECEPTOR", "RESIDENT"] as const) {
      expect(podeFazer(perfil, "biblioteca.gerenciar")).toBe(false);
      expect(podeFazer(perfil, "cientifico.excluir_projeto")).toBe(false);
      expect(podeFazer(perfil, "cientifico.relatorios")).toBe(false);
    }
    expect(podeFazer("RESIDENT", "biblioteca.enviar")).toBe(false);
  });

  it("somente a coordenação publica aviso, responde e exclui trocas e vê auditoria", () => {
    for (const perfil of ["PRECEPTOR", "RESIDENT"] as const) {
      expect(podeFazer(perfil, "aviso.publicar")).toBe(false);
      expect(podeFazer(perfil, "troca.responder")).toBe(false);
      expect(podeFazer(perfil, "auditoria.ver")).toBe(false);
      expect(podeFazer(perfil, "usuarios.gerenciar")).toBe(false);
    }
  });

  it("trocas: só o residente pede; residente não vê os pedidos dos outros; preceptor só lê", () => {
    expect(podeFazer("COORDINATOR", "troca.pedir")).toBe(false);
    expect(podeFazer("PRECEPTOR", "troca.pedir")).toBe(false);
    expect(podeFazer("RESIDENT", "troca.ver")).toBe(false);
    expect(podeFazer("PRECEPTOR", "troca.ver")).toBe(true);
    expect(podeFazer("COORDINATOR", "troca.ver")).toBe(true);
  });

  it("ehPerfil rejeita valores desconhecidos", () => {
    expect(ehPerfil("RESIDENT")).toBe(true);
    expect(ehPerfil("ADMIN")).toBe(false);
    expect(ehPerfil(undefined)).toBe(false);
  });
});

describe("egresso (concluiu a residência)", () => {
  it("só consulta: histórico próprio e trabalhos, sem escalas, trocas, avisos ou envios", () => {
    expect(podeFazer("GRADUATE", "desempenho.historico_proprio")).toBe(true);
    expect(podeFazer("GRADUATE", "cientifico.ver")).toBe(true);
    for (const acao of [
      "escala.ver_publicada",
      "troca.pedir",
      "troca.ver",
      "aviso.ler",
      "cientifico.criar",
      "biblioteca.enviar",
      "desempenho.feedback_responder",
      "ocorrencia.enviar",
      "usuarios.gerenciar",
    ] as const) {
      expect(podeFazer("GRADUATE", acao)).toBe(false);
    }
  });

  it("abre só o Início, o Histórico e os Trabalhos (com os arquivos)", () => {
    expect(rotaPermitidaAoEgresso("/")).toBe(true);
    expect(rotaPermitidaAoEgresso("/desempenho/historico")).toBe(true);
    expect(rotaPermitidaAoEgresso("/cientifico/trabalhos/abc")).toBe(true);
    expect(rotaPermitidaAoEgresso("/cientifico/documentos/abc/arquivo")).toBe(true);
    expect(rotaPermitidaAoEgresso("/cientifico/biblioteca")).toBe(false);
    expect(rotaPermitidaAoEgresso("/escalas/minha")).toBe(false);
    expect(rotaPermitidaAoEgresso("/desempenho/feedback")).toBe(false);
    expect(rotaPermitidaAoEgresso("/cientifico/trabalhos-falsos")).toBe(false);
  });

  it("não edita nem envia nada nos trabalhos de que participou", () => {
    expect(podeEditarProjeto("GRADUATE", "LEAD")).toBe(false);
    expect(podeConduzirEtapas("GRADUATE", "ADVISOR")).toBe(false);
    expect(podeEnviarDocumento({ perfil: "GRADUATE", contexto: { area: "PROJECT" }, papelNoProjeto: "LEAD" })).toBe(false);
  });
});

describe("faltas e atrasos", () => {
  it("coordenação registra e aprecia; preceptor só registra; residente e egresso não têm acesso", () => {
    expect(podeFazer("COORDINATOR", "faltas.registrar")).toBe(true);
    expect(podeFazer("COORDINATOR", "faltas.apreciar")).toBe(true);
    expect(podeFazer("PRECEPTOR", "faltas.registrar")).toBe(true);
    expect(podeFazer("PRECEPTOR", "faltas.apreciar")).toBe(false);
    for (const perfil of ["RESIDENT", "GRADUATE"] as const) {
      expect(podeFazer(perfil, "faltas.registrar")).toBe(false);
      expect(podeFazer(perfil, "faltas.apreciar")).toBe(false);
    }
  });
});
