import { diasAte } from "@/lib/datas";

/** Quantos dias para trás e para a frente o cartão "Hoje no serviço" deixa navegar. */
export const LIMITE_DIAS_NO_SERVICO = 60;

/**
 * O dia mostrado no cartão "Hoje no serviço" do Início, a partir do parâmetro `?dia=` da URL.
 * Data inválida ou fora do limite volta para hoje.
 */
export function lerDiaNoServico(valor: unknown, hoje: string, limite = LIMITE_DIAS_NO_SERVICO): string {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return hoje;
  const data = new Date(`${valor}T00:00:00Z`);
  if (Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== valor) return hoje;
  return Math.abs(diasAte(hoje, valor)) <= limite ? valor : hoje;
}

/** Se dá para andar mais um dia nessa direção sem passar do limite. */
export function podeIrPara(dia: string, hoje: string, direcao: -1 | 1, limite = LIMITE_DIAS_NO_SERVICO): boolean {
  return Math.abs(diasAte(hoje, dia) + direcao) <= limite;
}
