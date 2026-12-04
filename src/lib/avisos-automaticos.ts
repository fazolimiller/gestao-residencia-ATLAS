/**
 * Avisos automáticos do Desempenho (funções puras, sem banco nem sessão).
 *
 * Um aviso por tipo de formulário, fixado no topo do quadro de avisos do Início:
 * - Avaliação: aparece para preceptores e coordenadores que ainda têm residentes para avaliar;
 * - Feedback: aparece para residentes que ainda têm pessoas do staff para avaliar.
 * Some para cada pessoa quando ela termina e para todos quando a rodada é finalizada. A coordenação
 * edita o título, o texto e o rótulo do botão; o público, o prazo e o link são automáticos.
 */

export type TipoAvisoAutomatico = "EVALUATION" | "FEEDBACK";
export const TIPOS_AVISO_AUTOMATICO: readonly TipoAvisoAutomatico[] = ["EVALUATION", "FEEDBACK"];

export type TextosAvisoAutomatico = { titulo: string; texto: string; botao: string };

/** Textos usados enquanto a coordenação não editar o aviso. */
export const TEXTOS_PADRAO_AVISO_AUTOMATICO: Record<TipoAvisoAutomatico, TextosAvisoAutomatico> = {
  EVALUATION: {
    titulo: "Avaliação aberta",
    texto: "Avalie os residentes deste quadrimestre.",
    botao: "Avaliar residentes",
  },
  FEEDBACK: {
    titulo: "Feedback ativo! Avalie seus preceptores",
    texto: "Sua opinião ajuda a melhorar a residência. As respostas são anônimas para o preceptor.",
    botao: "Responder o feedback",
  },
};

export const ROTULO_AVISO_AUTOMATICO: Record<TipoAvisoAutomatico, string> = {
  EVALUATION: "Avaliação",
  FEEDBACK: "Feedback",
};

/** Quem vê o aviso, em texto (mostrado à coordenação). */
export const PUBLICO_AVISO_AUTOMATICO: Record<TipoAvisoAutomatico, string> = {
  EVALUATION: "preceptores e coordenadores que ainda têm residentes para avaliar",
  FEEDBACK: "residentes que ainda têm preceptores para avaliar",
};

export const LIMITES_AVISO_AUTOMATICO = {
  titulo: { min: 3, max: 120 },
  texto: { min: 1, max: 1000 },
  botao: { min: 2, max: 40 },
} as const;

export function ehTipoAvisoAutomatico(v: unknown): v is TipoAvisoAutomatico {
  return v === "EVALUATION" || v === "FEEDBACK";
}

/** Valida os textos editados pela coordenação. */
export function validarAvisoAutomatico(entrada: TextosAvisoAutomatico): { ok: TextosAvisoAutomatico } | { erro: string } {
  const titulo = entrada.titulo.trim();
  const texto = entrada.texto.trim();
  const botao = entrada.botao.trim();
  const L = LIMITES_AVISO_AUTOMATICO;
  if (titulo.length < L.titulo.min) return { erro: `O título precisa ter ao menos ${L.titulo.min} caracteres.` };
  if (titulo.length > L.titulo.max) return { erro: `O título pode ter até ${L.titulo.max} caracteres.` };
  if (texto.length < L.texto.min) return { erro: "Escreva o texto do aviso." };
  if (texto.length > L.texto.max) return { erro: `O texto pode ter até ${L.texto.max.toLocaleString("pt-BR")} caracteres.` };
  if (botao.length < L.botao.min) return { erro: "Escreva o texto do botão." };
  if (botao.length > L.botao.max) return { erro: `O texto do botão pode ter até ${L.botao.max} caracteres.` };
  return { ok: { titulo, texto, botao } };
}

function dataBr(iso: string): string {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}

/**
 * Faixa do prazo de quem ainda tem respostas pendentes (`faltam` > 0) numa rodada.
 * Ex.: "Até 20/12/2026 · faltam 6 residentes para você avaliar".
 */
export function faixaDoPrazo(
  r: { tipo: TipoAvisoAutomatico; prazo: string; faltam: number },
  hoje: string,
): { texto: string; vencido: boolean } {
  const vencido = hoje > r.prazo;
  const um = r.faltam === 1;
  const quem =
    r.tipo === "EVALUATION"
      ? `${r.faltam} ${um ? "residente" : "residentes"}`
      : `${r.faltam} ${um ? "pessoa" : "pessoas"} do staff`;
  if (vencido) return { vencido, texto: `Prazo vencido em ${dataBr(r.prazo)} · ainda ${um ? "falta" : "faltam"} ${quem}` };
  const final = r.tipo === "EVALUATION" ? " para você avaliar" : "";
  return { vencido, texto: `Até ${dataBr(r.prazo)} · ${um ? "falta" : "faltam"} ${quem}${final}` };
}

/** Faixa do prazo para quem só acompanha a rodada (a coordenação, no Feedback). */
export function faixaDoPrazoGestao(prazo: string, hoje: string): { texto: string; vencido: boolean } {
  const vencido = hoje > prazo;
  return { vencido, texto: vencido ? `Prazo vencido em ${dataBr(prazo)}` : `Até ${dataBr(prazo)}` };
}

/** "9 de 14 avaliadores já terminaram" / "11 de 18 residentes já responderam". */
export function resumoAndamento(tipo: TipoAvisoAutomatico, concluidos: number, total: number): string {
  return tipo === "EVALUATION"
    ? `${concluidos} de ${total} ${total === 1 ? "avaliador" : "avaliadores"} já ${concluidos === 1 ? "terminou" : "terminaram"}`
    : `${concluidos} de ${total} ${total === 1 ? "residente" : "residentes"} já ${concluidos === 1 ? "respondeu" : "responderam"}`;
}

/** Um aviso automático como o quadro de avisos o mostra (montado no servidor). */
export type ItemAvisoAutomatico = {
  tipo: TipoAvisoAutomatico;
  titulo: string;
  texto: string;
  botao: string;
  /** Rodadas em que quem está vendo ainda tem respostas pendentes (com o botão para o formulário). */
  pessoais: { rodadaId: string; rotulo: string; link: string; faixa: { texto: string; vencido: boolean } }[];
  /** Só para a coordenação: andamento das rodadas abertas e os textos para editar. */
  gestao?: {
    publico: string;
    rodadas: {
      rodadaId: string;
      rotulo: string;
      link: string;
      faixa: { texto: string; vencido: boolean };
      andamento: string;
      faltam: string[];
    }[];
  };
};
