/**
 * Trocas (funções puras, sem banco nem sessão).
 *
 * O residente pede a troca de qualquer coisa em texto livre, com anexos opcionais. A coordenação
 * responde uma única vez (texto e "Atendido" ou "Negado") e faz os ajustes à mão na Escala do mês:
 * nada do pedido altera a escala. Respondido ou cancelado, o pedido fica no histórico e não muda
 * mais. Enquanto aguarda resposta, o residente pode cancelar e a coordenação pode excluir.
 *
 * Quem vê: o residente, só os próprios pedidos; a coordenação e os preceptores, todos.
 * Só a coordenação responde e exclui.
 */
import { LIMITES_OCORRENCIA } from "@/lib/ocorrencias/regras";

export type SituacaoTroca = "PENDING" | "GRANTED" | "DENIED" | "CANCELLED";

export const ROTULO_SITUACAO_TROCA: Record<SituacaoTroca, string> = {
  PENDING: "Aguardando resposta",
  GRANTED: "Atendido",
  DENIED: "Negado",
  CANCELLED: "Cancelado",
};

/** Os anexos seguem as mesmas regras das Ocorrências (validadas por `validarAnexos`). */
export const LIMITES_TROCA = {
  texto: { min: 5, max: 2000 },
  resposta: { min: 2, max: 2000 },
  anexos: LIMITES_OCORRENCIA.anexos,
} as const;

/** Valida o texto do pedido. */
export function validarPedidoTroca(texto: string): { ok: string } | { erro: string } {
  const t = texto.trim();
  if (t.length < LIMITES_TROCA.texto.min) return { erro: "Descreva a troca que você quer pedir." };
  if (t.length > LIMITES_TROCA.texto.max) return { erro: `O pedido deve ter no máximo ${LIMITES_TROCA.texto.max} caracteres.` };
  return { ok: t };
}

/** Valida a resposta da coordenação: o resultado (atendido ou negado) e o texto. */
export function validarRespostaTroca(entrada: {
  resultado: string;
  resposta: string;
}): { ok: { resultado: "GRANTED" | "DENIED"; resposta: string } } | { erro: string } {
  if (entrada.resultado !== "GRANTED" && entrada.resultado !== "DENIED") return { erro: "Marque se o pedido foi atendido ou negado." };
  const r = entrada.resposta.trim();
  if (r.length < LIMITES_TROCA.resposta.min) return { erro: "Escreva a resposta." };
  if (r.length > LIMITES_TROCA.resposta.max) return { erro: `A resposta deve ter no máximo ${LIMITES_TROCA.resposta.max} caracteres.` };
  return { ok: { resultado: entrada.resultado, resposta: r } };
}

/** Só o pedido que aguarda resposta pode ser respondido, cancelado ou excluído. Depois é histórico. */
export function pedidoEmAberto(situacao: SituacaoTroca): boolean {
  return situacao === "PENDING";
}

/** Quem pode ver um pedido: quem pediu, a coordenação e os preceptores (`veTodos`). */
export function podeVerTroca(usuario: { id: string; veTodos: boolean }, pedido: { residentId: string }): boolean {
  return usuario.veTodos || pedido.residentId === usuario.id;
}
