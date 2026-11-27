export type NumeroDaFaixa = {
  rotulo: string;
  valor: React.ReactNode;
  /** "perigo" (vermelho) e "atencao" (amarelo) destacam o número. */
  tom?: "normal" | "atencao" | "perigo";
  /** Linha extra abaixo do rótulo (ex.: residentes por ano). */
  extra?: React.ReactNode;
};

const COLUNAS = { 3: "sm:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-5" } as const;
const COR = { normal: "text-navy", atencao: "text-warning", perigo: "text-danger" } as const;

/**
 * Faixa de números do topo das telas (resumo). As linhas entre os números vêm do espaço de 1px do
 * grid sobre o fundo de borda, então funcionam em qualquer quantidade de colunas.
 */
export function FaixaNumeros({
  itens,
  colunas,
  className = "mb-5",
}: {
  itens: NumeroDaFaixa[];
  colunas: keyof typeof COLUNAS;
  className?: string;
}) {
  return (
    <dl
      className={`grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line shadow-card ${COLUNAS[colunas]} [&>*:last-child:nth-child(odd)]:col-span-2 sm:[&>*:last-child:nth-child(odd)]:col-span-1 ${className}`}
    >
      {itens.map((x) => (
        <div key={x.rotulo} className="flex flex-col bg-surface px-5 py-3.5">
          <dt className="order-2 text-xs text-ink-muted">{x.rotulo}</dt>
          <dd className={`order-1 text-2xl font-semibold tabular-nums tracking-tight ${COR[x.tom ?? "normal"]}`}>{x.valor}</dd>
          {x.extra && <dd className="order-3 mt-1 text-xs text-ink-secondary">{x.extra}</dd>}
        </div>
      ))}
    </dl>
  );
}
