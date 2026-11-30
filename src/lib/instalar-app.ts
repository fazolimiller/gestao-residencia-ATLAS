/**
 * Regras do aviso "Adicionar à tela inicial" (funções puras, testadas em instalar-app.test.ts).
 * O aviso aparece só no celular ou tablet, quando o Atlas está aberto no navegador (não instalado)
 * e a pessoa não o dispensou nos últimos dias.
 */

export type Plataforma = "ios" | "android";

/** Dias que o aviso fica escondido depois de "Agora não". */
export const DIAS_DISPENSADO = 30;
export const CHAVE_DISPENSADO = "atlas:instalar-dispensado-em";

/**
 * Plataforma a partir do user agent. O iPad com iPadOS se apresenta como Mac, então também
 * olhamos se a tela é de toque (`toques` = navigator.maxTouchPoints).
 */
export function plataformaMovel(userAgent: string, toques = 0): Plataforma | null {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return "ios";
  if (/Macintosh/i.test(userAgent) && toques > 1) return "ios";
  if (/Android/i.test(userAgent)) return "android";
  return null;
}

/** Ainda dentro do prazo de dispensa? `dispensadoEm` é o valor guardado (milissegundos, em texto). */
export function aindaDispensado(dispensadoEm: string | null, agora: number): boolean {
  const quando = Number(dispensadoEm);
  if (!dispensadoEm || !Number.isFinite(quando)) return false;
  return agora - quando < DIAS_DISPENSADO * 24 * 60 * 60 * 1000;
}

export function deveMostrarAviso(opcoes: {
  plataforma: Plataforma | null;
  instalado: boolean;
  dispensadoEm: string | null;
  agora: number;
}): boolean {
  if (!opcoes.plataforma || opcoes.instalado) return false;
  return !aindaDispensado(opcoes.dispensadoEm, opcoes.agora);
}
