/** Funções puras da árvore de pastas da Biblioteca. */

export type No = { id: string; parentId: string | null };

/** Todas as pastas abaixo de `id` (sem incluir a própria). */
export function descendentes(nos: readonly No[], id: string): string[] {
  const saida: string[] = [];
  const fila = [id];
  while (fila.length) {
    const atual = fila.shift()!;
    for (const n of nos) {
      if (n.parentId === atual) {
        saida.push(n.id);
        fila.push(n.id);
      }
    }
  }
  return saida;
}

/** Arquivos de cada pasta somando os das subpastas. `diretos`: quantos documentos estão direto em cada pasta. */
export function contarComSubpastas(nos: readonly No[], diretos: ReadonlyMap<string, number>): Map<string, number> {
  return new Map(
    nos.map((n) => [n.id, [n.id, ...descendentes(nos, n.id)].reduce((soma, id) => soma + (diretos.get(id) ?? 0), 0)]),
  );
}
