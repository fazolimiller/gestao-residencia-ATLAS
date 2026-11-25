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
  | "aviso.ler"
  | "cientifico.ver" // trabalhos, Biblioteca e Modelos (todos veem e baixam)
  | "cientifico.criar" // criar trabalho científico
  | "biblioteca.enviar" // enviar arquivo à Biblioteca e aos Modelos
  | "biblioteca.gerenciar" // pastas, substituir/editar documentos e apagar qualquer um
  | "cientifico.excluir_projeto"
  | "cientifico.relatorios";

// As permissões por projeto (quem participa) e por documento (quem enviou) dependem de contexto
// e ficam em `src/lib/cientifico/regras.ts`; aqui estão só as que dependem apenas do perfil.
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
    "cientifico.ver",
    "cientifico.criar",
    "biblioteca.enviar",
    "biblioteca.gerenciar",
    "cientifico.excluir_projeto",
    "cientifico.relatorios",
  ],
  PRECEPTOR: ["escala.ver_publicada", "aviso.ler", "cientifico.ver", "cientifico.criar", "biblioteca.enviar"],
  RESIDENT: ["escala.ver_publicada", "folga.pedir", "aviso.ler", "cientifico.ver", "cientifico.criar"],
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
