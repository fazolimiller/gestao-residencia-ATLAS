/**
 * Matriz de permissões do Atlas. Funções puras, sem acesso a banco ou sessão.
 * Toda rota e ação do servidor deve consultar esta matriz (nunca só a interface).
 */
/** GRADUATE: egresso (concluiu a residência), só consulta o próprio histórico. */
export type Perfil = "COORDINATOR" | "PRECEPTOR" | "RESIDENT" | "GRADUATE";

export type Acao =
  | "usuarios.gerenciar"
  | "auditoria.ver"
  | "configuracoes.gerenciar"
  | "cadastros.gerenciar" // serviços e feriados
  | "escala.gerenciar" // estágios, plantões, atribuição, publicação
  | "escala.ver_publicada"
  | "troca.pedir" // pedir troca (Escalas › Trocas) e ver os próprios pedidos
  | "troca.ver" // ver todos os pedidos de troca
  | "troca.responder" // responder ou excluir pedidos de troca em aberto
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
  | "ocorrencia.enviar"
  | "ocorrencia.responder" // ver e responder todas as ocorrências
  | "faltas.registrar" // registrar faltas e atrasos e ver o quadro (o residente não vê nada)
  | "faltas.apreciar"; // aceitar ou recusar registros, editar e excluir aceitos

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
    "desempenho.avaliar",
    "desempenho.feedback_proprio",
    "ocorrencia.responder",
    "faltas.registrar",
    "faltas.apreciar",
  ],
  PRECEPTOR: [
    "escala.ver_publicada",
    "troca.ver",
    "aviso.ler",
    "cientifico.ver",
    "cientifico.criar",
    "biblioteca.enviar",
    "desempenho.avaliar",
    "desempenho.feedback_proprio",
    "ocorrencia.enviar",
    "faltas.registrar",
  ],
  RESIDENT: [
    "escala.ver_publicada",
    "troca.pedir",
    "aviso.ler",
    "cientifico.ver",
    "cientifico.criar",
    "desempenho.historico_proprio",
    "desempenho.feedback_responder",
    "ocorrencia.enviar",
  ],
  // Egresso: só consulta. Os trabalhos dele ficam só para leitura (ver `cientifico/regras.ts`) e as
  // páginas a que tem acesso estão em ROTAS_EGRESSO.
  GRADUATE: ["cientifico.ver", "desempenho.historico_proprio"],
};

/**
 * Páginas que o egresso pode abrir (o resto redireciona ao Início). O Científico fica restrito aos
 * Trabalhos e aos arquivos deles, sem a Biblioteca.
 */
export const ROTAS_EGRESSO = ["/", "/perfil", "/desempenho/historico", "/cientifico/trabalhos", "/cientifico/documentos"] as const;

/** Cabeçalho com o caminho da página, preenchido pelo `proxy.ts`. */
export const CABECALHO_CAMINHO = "x-atlas-caminho";

export function rotaPermitidaAoEgresso(caminho: string): boolean {
  return ROTAS_EGRESSO.some((r) => (r === "/" ? caminho === "/" : caminho === r || caminho.startsWith(`${r}/`)));
}

export function podeFazer(perfil: Perfil, acao: Acao): boolean {
  return MATRIZ[perfil].includes(acao);
}

export function ehPerfil(valor: unknown): valor is Perfil {
  return valor === "COORDINATOR" || valor === "PRECEPTOR" || valor === "RESIDENT" || valor === "GRADUATE";
}

/** Rótulo de cada perfil. A matriz (PLACEHOLDER) não é um perfil de login: é a vaga de escala de um R1 sem nome. */
export const ROTULO_PERFIL: Record<Perfil | "PLACEHOLDER", string> = {
  COORDINATOR: "Coordenador",
  PRECEPTOR: "Preceptor",
  RESIDENT: "Residente",
  GRADUATE: "Egresso",
  PLACEHOLDER: "Matriz",
};
