import Link from "next/link";
import { Archive } from "lucide-react";
import { rotuloAnoResidencia } from "@/lib/desempenho/regras";
import { Segmentado } from "@/components/ui/segmentado";

/**
 * Escolha do ano da residência (o atual e os cinco seguintes, ex.: 2027/2028): filtra os resultados e
 * define em que ano se abre uma nova rodada. Também alterna entre resultados ativos e arquivados.
 * Usa links (funciona sem JavaScript e mantém o endereço).
 */
export function SeletorAnoResultados({
  base,
  anos,
  ano,
  arquivados,
  quantidadeArquivadas,
}: {
  base: string;
  anos: number[];
  ano: number;
  arquivados: boolean;
  /** Arquivadas no ano escolhido (só mostra o filtro quando há alguma, ou quando ele já está ativo). */
  quantidadeArquivadas: number;
}) {
  const href = (a: number, arq: boolean) => `${base}?ano=${a}${arq ? "&arquivados=1" : ""}`;
  return (
    <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2">
      <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted" aria-hidden="true">
        Ano da residência
      </span>
      <Segmentado
        rotulo="Ano da residência"
        opcoes={anos.map((a) => ({ chave: String(a), href: href(a, arquivados), rotulo: rotuloAnoResidencia(a), ativo: a === ano }))}
      />
      {(quantidadeArquivadas > 0 || arquivados) && (
        <Link
          href={href(ano, !arquivados)}
          aria-current={arquivados ? "page" : undefined}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm ${
            arquivados
              ? "bg-active font-semibold text-petrol-text"
              : "text-ink-secondary hover:bg-bg hover:text-navy"
          }`}
        >
          <Archive size={15} aria-hidden="true" />
          {arquivados ? "Mostrando arquivados · voltar aos ativos" : `Arquivados (${quantidadeArquivadas})`}
        </Link>
      )}
    </div>
  );
}
