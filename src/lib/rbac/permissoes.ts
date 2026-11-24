/**
 * Matriz de permissões do Atlas. Funções puras, sem acesso a banco ou sessão.
 * Toda rota e ação do servidor deve consultar esta matriz (nunca só a interface).
 */
export type Perfil = "COORDINATOR" | "PRECEPTOR" | "RESIDENT";

export type Acao =
  | "usuarios.gerenciar"
  | "auditoria.ver"
  | "configuracoes.gerenciar"
  | "cadastros.gerenciar" // serviços e feriados
  | "escala.gerenciar" // estágios, plantões, atribuição, publicação
  | "escala.ver_publicada"
  | "escala.ver_rascunho"
  | "folga.pedir"
  | "folga.decidir"
  | "aviso.publicar"
  | "aviso.ler";

const MATRIZ: Record<Perfil, readonly Acao[]> = {
  COORDINATOR: [
    "usuarios.gerenciar",
    "auditoria.ver",
    "configuracoes.gerenciar",
    "cadastros.gerenciar",
    "escala.gerenciar",
    "escala.ver_publicada",
    "escala.ver_rascunho",
    "folga.decidir",
    "aviso.publicar",
    "aviso.ler",
  ],
  PRECEPTOR: ["escala.ver_publicada", "aviso.ler"],
  RESIDENT: ["escala.ver_publicada", "folga.pedir", "aviso.ler"],
};

export function podeFazer(perfil: Perfil, acao: Acao): boolean {
  return MATRIZ[perfil].includes(acao);
}

export function ehPerfil(valor: unknown): valor is Perfil {
  return valor === "COORDINATOR" || valor === "PRECEPTOR" || valor === "RESIDENT";
}

export const ROTULO_PERFIL: Record<Perfil, string> = {
  COORDINATOR: "Coordenador",
  PRECEPTOR: "Preceptor",
  RESIDENT: "Residente",
};
