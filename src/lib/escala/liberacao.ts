/**
 * Liberação temporária da Escala do mês para um residente (funções puras, testadas em
 * escala-liberacao.test.ts).
 *
 * A coordenação libera um ou mais residentes, sempre com prazo, para editar a Escala do mês: escala
 * diária, rotina de sábado e feriado, noturno e folgas. O que o residente liberado altera entra publicado na
 * hora. Publicar o mês, o quadro de rodízio e as regras de folga continuam só da coordenação.
 */

/** Prazo máximo de uma liberação, em dias a partir de hoje. VALOR DE EXEMPLO: ajuste se precisar. */
export const PRAZO_MAXIMO_LIBERACAO_DIAS = 366;

/** A liberação vale até `ate` (aaaa-mm-dd), inclusive. `hoje` em aaaa-mm-dd (fuso de São Paulo). */
export function liberacaoAtiva(ate: string | null, hoje: string): boolean {
  return ate !== null && ate >= hoje;
}

/** Valida a data final de uma nova liberação. */
export function validarPrazoLiberacao(ate: string, hoje: string): { ok: string } | { erro: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ate)) return { erro: "Informe até quando vale a liberação." };
  const d = new Date(`${ate}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== ate) return { erro: "Informe uma data válida." };
  if (ate < hoje) return { erro: "A data final não pode ser no passado." };
  const limite = new Date(`${hoje}T00:00:00Z`);
  limite.setUTCDate(limite.getUTCDate() + PRAZO_MAXIMO_LIBERACAO_DIAS);
  if (d > limite) return { erro: `A liberação pode durar no máximo ${PRAZO_MAXIMO_LIBERACAO_DIAS} dias.` };
  return { ok: ate };
}
