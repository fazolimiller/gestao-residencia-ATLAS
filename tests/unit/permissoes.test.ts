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
];

function permitidas(perfil: Perfil) {
  return TODAS.filter((a) => podeFazer(perfil, a)).sort();
}

describe("matriz de permissões", () => {
  it("coordenador faz tudo, exceto pedir folga", () => {
    expect(permitidas("COORDINATOR")).toEqual(TODAS.filter((a) => a !== "folga.pedir").sort());
  });

  it("preceptor vê escala publicada, lê avisos, cria trabalhos e envia à Biblioteca", () => {
    expect(permitidas("PRECEPTOR")).toEqual(
      ["aviso.ler", "biblioteca.enviar", "cientifico.criar", "cientifico.ver", "escala.ver_publicada"].sort(),
    );
  });

  it("residente vê escala publicada, pede folga, lê avisos e cria trabalhos", () => {
    expect(permitidas("RESIDENT")).toEqual(
      ["aviso.ler", "cientifico.criar", "cientifico.ver", "escala.ver_publicada", "folga.pedir"].sort(),
    );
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
