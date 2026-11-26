import { describe, expect, it } from "vitest";
import { ehPerfil, podeFazer, type Acao, type Perfil } from "@/lib/rbac/permissoes";

const TODAS: Acao[] = [
  "usuarios.gerenciar",
  "auditoria.ver",
  "configuracoes.gerenciar",
  "cadastros.gerenciar",
  "escala.gerenciar",
  "escala.ver_publicada",
  "escala.ver_rascunho",
  "folga.pedir",
  "folga.decidir",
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
  "desempenho.identificar_autor",
  "ocorrencia.enviar",
  "ocorrencia.responder",
];

// O que só faz sentido para quem é avaliado ou relata: a coordenação não pede folga, não tem
// histórico de notas, não dá feedback e não envia ocorrências (só responde).
const SO_DE_QUEM_E_AVALIADO: Acao[] = [
  "folga.pedir",
  "desempenho.historico_proprio",
  "desempenho.feedback_responder",
  "ocorrencia.enviar",
];

function permitidas(perfil: Perfil) {
  return TODAS.filter((a) => podeFazer(perfil, a)).sort();
}

describe("matriz de permissões", () => {
  it("coordenador faz tudo, exceto o que é só de quem é avaliado (folga, histórico, feedback, ocorrência)", () => {
    expect(permitidas("COORDINATOR")).toEqual(TODAS.filter((a) => !SO_DE_QUEM_E_AVALIADO.includes(a)).sort());
  });

  it("preceptor vê escala, lê avisos, cria trabalhos, envia à Biblioteca, avalia, vê o próprio feedback e envia ocorrências", () => {
    expect(permitidas("PRECEPTOR")).toEqual(
      [
        "aviso.ler",
        "biblioteca.enviar",
        "cientifico.criar",
        "cientifico.ver",
        "escala.ver_publicada",
        "desempenho.avaliar",
        "desempenho.feedback_proprio",
        "ocorrencia.enviar",
      ].sort(),
    );
  });

  it("residente vê escala, pede folga, lê avisos, cria trabalhos, vê as próprias notas, dá feedback e envia ocorrências", () => {
    expect(permitidas("RESIDENT")).toEqual(
      [
        "aviso.ler",
        "cientifico.criar",
        "cientifico.ver",
        "escala.ver_publicada",
        "folga.pedir",
        "desempenho.historico_proprio",
        "desempenho.feedback_responder",
        "ocorrencia.enviar",
      ].sort(),
    );
  });

  it("Desempenho: preceptor não vê nota de ninguém; residente não avalia nem vê feedback do staff", () => {
    expect(podeFazer("PRECEPTOR", "desempenho.historico_proprio")).toBe(false);
    expect(podeFazer("PRECEPTOR", "desempenho.gerenciar")).toBe(false);
    expect(podeFazer("RESIDENT", "desempenho.avaliar")).toBe(false);
    expect(podeFazer("RESIDENT", "desempenho.feedback_proprio")).toBe(false);
    for (const perfil of ["PRECEPTOR", "RESIDENT"] as const) {
      expect(podeFazer(perfil, "desempenho.identificar_autor")).toBe(false);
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

  it("somente a coordenação publica aviso, decide folga e vê rascunho e auditoria", () => {
    for (const perfil of ["PRECEPTOR", "RESIDENT"] as const) {
      expect(podeFazer(perfil, "aviso.publicar")).toBe(false);
      expect(podeFazer(perfil, "folga.decidir")).toBe(false);
      expect(podeFazer(perfil, "escala.ver_rascunho")).toBe(false);
      expect(podeFazer(perfil, "auditoria.ver")).toBe(false);
      expect(podeFazer(perfil, "usuarios.gerenciar")).toBe(false);
    }
  });

  it("coordenador não pede folga (só residente)", () => {
    expect(podeFazer("COORDINATOR", "folga.pedir")).toBe(false);
  });

  it("ehPerfil rejeita valores desconhecidos", () => {
    expect(ehPerfil("RESIDENT")).toBe(true);
    expect(ehPerfil("ADMIN")).toBe(false);
    expect(ehPerfil(undefined)).toBe(false);
  });
});
