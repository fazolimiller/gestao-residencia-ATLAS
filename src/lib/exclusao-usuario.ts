/**
 * Regra da exclusão de contas (função pura, testada em exclusao-usuario.test.ts).
 *
 * Estágios, plantões, escalas e folgas são apagados junto com a conta. Já trabalhos, produções,
 * documentos e ocorrências pertencem também a outras pessoas e ao histórico da residência: o banco
 * não deixa apagar a conta enquanto eles existirem. Nesse caso, o caminho é desativar.
 */
export type VinculosQueImpedem = {
  trabalhos: number;
  producoes: number;
  documentos: number;
  ocorrencias: number;
};

const ROTULOS: Record<keyof VinculosQueImpedem, [string, string]> = {
  trabalhos: ["trabalho científico", "trabalhos científicos"],
  producoes: ["produção", "produções"],
  documentos: ["documento da biblioteca", "documentos da biblioteca"],
  ocorrencias: ["ocorrência", "ocorrências"],
};

/** Mensagem explicando por que a conta não pode ser excluída, ou `undefined` se pode. */
export function motivoParaNaoExcluir(v: VinculosQueImpedem): string | undefined {
  const itens = (Object.keys(ROTULOS) as (keyof VinculosQueImpedem)[])
    .filter((k) => v[k] > 0)
    .map((k) => `${v[k]} ${ROTULOS[k][v[k] === 1 ? 0 : 1]}`);
  if (itens.length === 0) return undefined;
  const lista = itens.length === 1 ? itens[0] : `${itens.slice(0, -1).join(", ")} e ${itens.at(-1)}`;
  return `Esta conta não pode ser excluída porque está ligada a ${lista}, que fazem parte do histórico da residência. Use Desativar: a pessoa perde o acesso e o histórico é mantido.`;
}
