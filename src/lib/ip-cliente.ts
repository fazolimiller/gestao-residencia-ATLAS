/**
 * IP do cliente a partir do cabeçalho `x-forwarded-for` (função pura, testada em ip-cliente.test.ts).
 *
 * Cada proxy acrescenta ao FIM da lista o IP de quem se conectou a ele; o começo da lista pode ser
 * inventado por quem faz a requisição. Por isso contamos de trás para frente: com `proxies` proxies
 * confiáveis à frente do app, o IP real do cliente é a entrada de número `proxies` a partir do fim.
 * - Cloud Run (endereço *.run.app ou domínio mapeado): 1 proxy, o do Google. É o padrão.
 * - Cloud Run atrás de um balanceador de carga do Google: 2.
 */
export function ipDoCliente(cabecalho: string | null | undefined, proxies = 1): string | undefined {
  if (!cabecalho) return undefined;
  const lista = cabecalho
    .split(",")
    .map((ip) => ip.trim())
    .filter(Boolean);
  if (lista.length === 0) return undefined;
  const saltos = Number.isInteger(proxies) && proxies > 0 ? proxies : 1;
  // Lista mais curta que o esperado: usa a entrada mais antiga que existe.
  return lista[Math.max(0, lista.length - saltos)];
}
