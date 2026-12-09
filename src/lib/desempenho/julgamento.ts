/**
 * Julgamento do Feedback pela coordenação: filtros da lista de respostas e etapas do processo
 * (funções puras, testadas em julgamento-feedback.test.ts). Nada aqui identifica quem respondeu.
 */
import type { Julgamento } from "@/lib/desempenho/rodadas";

export type FiltroSituacao = Julgamento | "ALL";
export type FiltroJulgamento = { situacao: FiltroSituacao; alvo: string; soTexto: boolean };

const SITUACOES: readonly FiltroSituacao[] = ["PENDING", "APPROVED", "INVALIDATED", "ALL"];

/**
 * Filtros pedidos na URL (`situacao`, `alvo`, `texto=1`). Sem situação escolhida, abre em
 * "Aguardando" enquanto houver o que julgar; depois, em "Todas".
 */
export function lerFiltroJulgamento(
  params: Record<string, string | string[] | undefined>,
  aguardando: number,
  alvosValidos: readonly string[],
): FiltroJulgamento {
  const texto = (v: unknown) => (typeof v === "string" ? v : "");
  const pedida = texto(params.situacao) as FiltroSituacao;
  const alvo = texto(params.alvo);
  return {
    situacao: SITUACOES.includes(pedida) ? pedida : aguardando > 0 ? "PENDING" : "ALL",
    alvo: alvosValidos.includes(alvo) ? alvo : "",
    soTexto: params.texto === "1",
  };
}

/** Respostas que passam nos filtros. Em "Todas", as que aguardam julgamento vêm primeiro. */
export function filtrarRespostas<T extends { julgamento: Julgamento; alvo: string; temTexto: boolean }>(
  respostas: readonly T[],
  filtro: FiltroJulgamento,
): T[] {
  const ordem: Record<Julgamento, number> = { PENDING: 0, APPROVED: 1, INVALIDATED: 2 };
  return respostas
    .filter((r) => filtro.situacao === "ALL" || r.julgamento === filtro.situacao)
    .filter((r) => !filtro.alvo || r.alvo === filtro.alvo)
    .filter((r) => !filtro.soTexto || r.temTexto)
    .map((r, i) => ({ r, i }))
    .sort((a, b) => (filtro.situacao === "ALL" ? ordem[a.r.julgamento] - ordem[b.r.julgamento] : 0) || a.i - b.i)
    .map(({ r }) => r);
}

/** Endereço da página com os filtros (os padrões ficam fora da URL). */
export function hrefFiltro(base: string, filtro: FiltroJulgamento): string {
  const q = new URLSearchParams();
  q.set("situacao", filtro.situacao);
  if (filtro.alvo) q.set("alvo", filtro.alvo);
  if (filtro.soTexto) q.set("texto", "1");
  return `${base}?${q}`;
}

export type EstadoEtapa = "feita" | "atual" | "futura";
export type EtapaFeedback = { titulo: string; detalhe: string; estado: EstadoEtapa };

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
  const todasRespondidas = r.esperadas > 0 && r.feitas >= r.esperadas;
  const respostas: EtapaFeedback = {
    titulo: "Respostas",
    detalhe: `${r.feitas} de ${r.esperadas}${r.finalizada ? "" : r.prazoVencido ? " · prazo vencido" : ""}`,
    estado: r.finalizada || todasRespondidas ? "feita" : "atual",
  };
  const julgamento: EtapaFeedback = {
    titulo: "Julgamento",
    detalhe:
      r.aguardando > 0
        ? `${r.aguardando} aguardando`
        : r.recebidas > 0
          ? "tudo julgado"
          : "nenhuma resposta ainda",
    estado: r.finalizada || (r.recebidas > 0 && r.aguardando === 0) ? "feita" : r.recebidas > 0 ? "atual" : "futura",
  };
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
