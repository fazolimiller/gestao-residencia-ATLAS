/**
 * Matrizes de escala (funções puras, testadas em matrizes.test.ts).
 *
 * A matriz é a vaga de um R1 que ainda não tem nome: a coordenação abre as vagas do ano de entrada,
 * escala cada uma no rodízio e na Escala do mês como se fosse um residente e, ao criar a conta do R1
 * em Usuários › Nova conta, escolhe a matriz. A matriz vira a conta da pessoa, com toda a escala já
 * feita, e some das opções. No banco, a matriz é um usuário com perfil PLACEHOLDER, sem login.
 */

/** Quantas vagas abrir de uma vez, por padrão (a coordenação pode mudar no formulário). */
export const VAGAS_PADRAO_POR_ANO = 6;
export const MAXIMO_DE_VAGAS_POR_VEZ = 20;

export function nomeDaMatriz(ciclo: number, numero: number): string {
  return `Matriz ${ciclo} (${numero})`;
}

/** Número da matriz pelo nome ("Matriz 2027 (3)" -> 3), ou `null` se o nome não for de matriz desse ciclo. */
export function numeroDaMatriz(nome: string, ciclo: number): number | null {
  const m = /^Matriz (\d{4}) \((\d+)\)$/.exec(nome);
  return m && Number(m[1]) === ciclo ? Number(m[2]) : null;
}

/** Números das próximas `quantidade` matrizes do ciclo, depois da maior que já existe. */
export function proximosNumeros(nomesExistentes: readonly string[], ciclo: number, quantidade: number): number[] {
  const maior = Math.max(0, ...nomesExistentes.map((n) => numeroDaMatriz(n, ciclo) ?? 0));
  return Array.from({ length: quantidade }, (_, i) => maior + i + 1);
}

/** Anos de entrada que podem receber matrizes: o ciclo de hoje e os dois seguintes. */
export function ciclosParaMatrizes(cicloAtual: number): number[] {
  return [cicloAtual, cicloAtual + 1, cicloAtual + 2];
}

/** E-mail interno da matriz: o domínio .invalid nunca recebe mensagens nem serve para entrar. */
export function emailDaMatriz(id: string): string {
  return `matriz-${id}@matriz.invalid`;
}
