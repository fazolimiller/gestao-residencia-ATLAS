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
  | "cientifico.relatorios"
  // Desempenho (Passo 3)
  | "desempenho.gerenciar" // quadrimestres, parâmetros, lançar notas, ver tudo do Desempenho
  | "desempenho.historico_proprio" // ver as próprias notas
  | "desempenho.avaliar" // avaliar residentes (gera a nota Ético-profissional)
  | "desempenho.feedback_responder" // dar feedback anônimo ao staff
  | "desempenho.feedback_proprio" // ver o próprio resultado do feedback
  | "desempenho.identificar_autor" // ver quem escreveu um feedback (com justificativa e auditoria)
  | "ocorrencia.enviar"
  | "ocorrencia.responder"; // ver e responder todas as ocorrências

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
    "desempenho.gerenciar",
    "desempenho.avaliar",
    "desempenho.feedback_proprio",
    "desempenho.identificar_autor",
    "ocorrencia.responder",
  ],
  PRECEPTOR: [
    "escala.ver_publicada",
    "aviso.ler",
    "cientifico.ver",
    "cientifico.criar",
    "biblioteca.enviar",
    "desempenho.avaliar",
    "desempenho.feedback_proprio",
    "ocorrencia.enviar",
  ],
  RESIDENT: [
    "escala.ver_publicada",
    "folga.pedir",
    "aviso.ler",
    "cientifico.ver",
    "cientifico.criar",
    "desempenho.historico_proprio",
    "desempenho.feedback_responder",
    "ocorrencia.enviar",
  ],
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
