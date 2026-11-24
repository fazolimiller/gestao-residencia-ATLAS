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
];

function permitidas(perfil: Perfil) {
  return TODAS.filter((a) => podeFazer(perfil, a)).sort();
}

describe("matriz de permissões", () => {
  it("coordenador faz tudo, exceto pedir folga", () => {
    expect(permitidas("COORDINATOR")).toEqual(TODAS.filter((a) => a !== "folga.pedir").sort());
  });

  it("preceptor só vê escala publicada e lê avisos", () => {
    expect(permitidas("PRECEPTOR")).toEqual(["aviso.ler", "escala.ver_publicada"]);
  });

  it("residente vê escala publicada, pede folga e lê avisos", () => {
    expect(permitidas("RESIDENT")).toEqual(["aviso.ler", "escala.ver_publicada", "folga.pedir"]);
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
