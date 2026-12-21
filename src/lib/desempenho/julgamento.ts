/**
 * Julgamento das respostas pela coordenação (Feedback e Avaliação): filtros da lista de respostas e
 * etapas do processo (funções puras, testadas em julgamento-feedback.test.ts). No Feedback, nada aqui
 * identifica quem respondeu: o filtro por autor só existe na Avaliação.
 */
import type { Julgamento } from "@/lib/desempenho/rodadas";

export type FiltroSituacao = Julgamento | "ALL";
/** "": todas; "com": só as que têm texto escrito; "sem": só as sem texto (boas para aprovar em lote). */
export type FiltroTexto = "" | "com" | "sem";
export type FiltroJulgamento = { situacao: FiltroSituacao; alvo: string; autor: string; texto: FiltroTexto };

const SITUACOES: readonly FiltroSituacao[] = ["PENDING", "APPROVED", "INVALIDATED", "ALL"];

/**
 * Filtros pedidos na URL (`situacao`, `alvo`, `autor`, `texto=1` com texto, `texto=0` sem texto). Sem
 * situação escolhida, abre em "Aguardando" enquanto houver o que julgar; depois, em "Todas". Pessoa
 * ou autor fora das listas válidas é ignorado (no Feedback, a lista de autores é sempre vazia).
 */
export function lerFiltroJulgamento(
  params: Record<string, string | string[] | undefined>,
  aguardando: number,
  alvosValidos: readonly string[],
  autoresValidos: readonly string[] = [],
): FiltroJulgamento {
  const texto = (v: unknown) => (typeof v === "string" ? v : "");
  const pedida = texto(params.situacao) as FiltroSituacao;
  const alvo = texto(params.alvo);
  const autor = texto(params.autor);
  return {
    situacao: SITUACOES.includes(pedida) ? pedida : aguardando > 0 ? "PENDING" : "ALL",
    alvo: alvosValidos.includes(alvo) ? alvo : "",
    autor: autoresValidos.includes(autor) ? autor : "",
    texto: params.texto === "1" ? "com" : params.texto === "0" ? "sem" : "",
  };
}

/** Respostas que passam nos filtros. Em "Todas", as que aguardam julgamento vêm primeiro. */
export function filtrarRespostas<T extends { julgamento: Julgamento; alvo: string; autor?: string; temTexto: boolean }>(
  respostas: readonly T[],
  filtro: FiltroJulgamento,
): T[] {
  const ordem: Record<Julgamento, number> = { PENDING: 0, APPROVED: 1, INVALIDATED: 2 };
  return respostas
    .filter((r) => filtro.situacao === "ALL" || r.julgamento === filtro.situacao)
    .filter((r) => !filtro.alvo || r.alvo === filtro.alvo)
    .filter((r) => !filtro.autor || r.autor === filtro.autor)
    .filter((r) => (filtro.texto === "com" ? r.temTexto : filtro.texto === "sem" ? !r.temTexto : true))
    .map((r, i) => ({ r, i }))
    .sort((a, b) => (filtro.situacao === "ALL" ? ordem[a.r.julgamento] - ordem[b.r.julgamento] : 0) || a.i - b.i)
    .map(({ r }) => r);
}

/** Endereço da página com os filtros (os padrões ficam fora da URL). */
export function hrefFiltro(base: string, filtro: FiltroJulgamento): string {
  const q = new URLSearchParams();
  q.set("situacao", filtro.situacao);
  if (filtro.alvo) q.set("alvo", filtro.alvo);
  if (filtro.autor) q.set("autor", filtro.autor);
  if (filtro.texto) q.set("texto", filtro.texto === "com" ? "1" : "0");
  return `${base}?${q}`;
}

export type EstadoEtapa = "feita" | "atual" | "futura";
export type EtapaFeedback = { titulo: string; detalhe: string; estado: EstadoEtapa };

/** As duas primeiras etapas, iguais no Feedback e na Avaliação: respostas e julgamento. */
function respostasEJulgamento(r: {
  feitas: number;
  esperadas: number;
  recebidas: number;
  aguardando: number;
  concluida: boolean;
  finalizada: boolean;
  prazoVencido: boolean;
}): [EtapaFeedback, EtapaFeedback] {
  const todasRespondidas = r.esperadas > 0 && r.feitas >= r.esperadas;
  return [
    {
      titulo: "Respostas",
      detalhe: `${r.feitas} de ${r.esperadas}${r.finalizada ? "" : r.prazoVencido ? " · prazo vencido" : ""}`,
      estado: r.finalizada || todasRespondidas ? "feita" : "atual",
    },
    {
      titulo: "Julgamento",
      detalhe:
        r.aguardando > 0
          ? `${r.aguardando} aguardando`
          : r.recebidas > 0
            ? "tudo julgado"
            : "nenhuma resposta ainda",
      estado: r.concluida || (r.recebidas > 0 && r.aguardando === 0) ? "feita" : r.recebidas > 0 ? "atual" : "futura",
    },
  ];
}

/**
 * As quatro etapas do Feedback, para a coordenação ver em que ponto está: residentes respondem,
 * a coordenação julga cada resposta, finaliza e o staff vê o próprio resultado.
 */
export function etapasDoFeedback(r: {
  feitas: number;
  esperadas: number;
  recebidas: number;
  aguardando: number;
  finalizada: boolean;
  prazoVencido: boolean;
}): EtapaFeedback[] {
  const [respostas, julgamento] = respostasEJulgamento({ ...r, concluida: r.finalizada });
  const finalizar: EtapaFeedback = {
    titulo: "Finalizar",
    detalhe: r.finalizada ? "finalizado" : r.aguardando > 0 ? "depois de julgar tudo" : "pronto para finalizar",
    estado: r.finalizada ? "feita" : r.recebidas > 0 && r.aguardando === 0 ? "atual" : "futura",
  };
  const resultado: EtapaFeedback = {
    titulo: "Resultado",
    detalhe: r.finalizada ? "visível para o staff" : "o staff vê o seu",
    estado: r.finalizada ? "feita" : "futura",
  };
  return [respostas, julgamento, finalizar, resultado];
}

/**
 * As quatro etapas da Avaliação: o staff avalia, a coordenação julga as avaliações dos preceptores
 * (as dela já entram aprovadas), a rodada é finalizada (sozinha, quando todos respondem, ou pela
 * coordenação) e as notas Ético-profissional são publicadas no Histórico.
 */
export function etapasDaAvaliacao(r: {
  feitas: number;
  esperadas: number;
  recebidas: number;
  aguardando: number;
  finalizada: boolean;
  publicada: boolean;
  prazoVencido: boolean;
}): EtapaFeedback[] {
  const [respostas, julgamento] = respostasEJulgamento({ ...r, concluida: r.publicada && r.aguardando === 0 });
  const finalizar: EtapaFeedback = {
    titulo: "Finalizar",
    detalhe: r.finalizada ? "finalizada" : "sozinha, quando todos responderem",
    estado: r.finalizada ? "feita" : r.esperadas > 0 && r.feitas >= r.esperadas ? "atual" : "futura",
  };
  const publicar: EtapaFeedback = {
    titulo: "Publicar notas",
    detalhe: r.publicada
      ? r.aguardando > 0
        ? "publicadas · há o que julgar"
        : "no Histórico"
      : !r.finalizada
        ? "depois de finalizar"
        : r.aguardando > 0
          ? "depois de julgar tudo"
          : "pronto para publicar",
    estado: r.publicada ? (r.aguardando > 0 ? "atual" : "feita") : r.finalizada && r.aguardando === 0 ? "atual" : "futura",
  };
  return [respostas, julgamento, finalizar, publicar];
}
