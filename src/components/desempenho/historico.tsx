import Link from "next/link";
import {
  DIMENSOES,
  ROTULO_DIMENSAO,
  type AbaHistorico,
  type AnoResidente,
} from "@/lib/desempenho/notas";
import { abaixoDoMinimo, formatarNota, rotuloAnoResidencia, rotuloQuadrimestre } from "@/lib/desempenho/regras";

/** Nota com destaque em vermelho quando fica abaixo do mínimo (com texto para leitores de tela). */
export function Nota({ valor, minima, forte = false }: { valor: number | null; minima: number; forte?: boolean }) {
  if (valor === null) {
    return (
      <span className="text-ink-muted">
        <span aria-hidden="true">—</span>
        <span className="sr-only">não lançada</span>
      </span>
    );
  }
  const abaixo = abaixoDoMinimo(valor, minima);
  return (
    <span
      className={`tabular-nums ${abaixo ? "font-semibold text-danger" : forte ? "font-semibold text-navy" : "text-ink"}`}
    >
      {formatarNota(valor)}
      {abaixo && <span className="sr-only"> (abaixo da nota mínima)</span>}
    </span>
  );
}

/**
 * Histórico de notas de um residente em três abas (ME1, ME2 e ME3). As abas são links, para
 * funcionar sem JavaScript; `hrefAba` monta o endereço de cada uma.
 */
export function HistoricoNotas({
  abas,
  abaAtiva,
  hrefAba,
  notaMinima,
}: {
  abas: AbaHistorico[];
  abaAtiva: AnoResidente;
  hrefAba: (ano: AnoResidente) => string;
  notaMinima: number;
}) {
  const aba = abas.find((a) => a.anoResidente === abaAtiva) ?? abas[0];
  const vazia = aba.linhas.every((l) => l.notas === null);

  return (
    <section className="rounded-2xl border border-line bg-surface shadow-card">
      <nav aria-label="Ano de residência" className="flex gap-1 border-b border-line px-4 pt-3">
        {abas.map((a) => {
          const ativa = a.anoResidente === aba.anoResidente;
          return (
            <Link
              key={a.anoResidente}
              href={hrefAba(a.anoResidente)}
              scroll={false}
              aria-current={ativa ? "page" : undefined}
              className={`-mb-px rounded-t-lg border-b-2 px-4 py-2.5 text-sm font-semibold ${
                ativa ? "border-petrol text-petrol-text" : "border-transparent text-ink-secondary hover:text-navy"
              }`}
            >
              {a.anoResidente}
            </Link>
          );
        })}
      </nav>

      <div className="p-6">
        <h2 className="text-base font-semibold tracking-tight text-navy">
          {aba.anoResidente}
          {aba.anoResidencia !== null && (
            <span className="font-normal text-ink-secondary"> · Ano da residência {rotuloAnoResidencia(aba.anoResidencia)}</span>
          )}
        </h2>

        {vazia ? (
          <p className="mt-3 text-sm text-ink-muted">Ainda não há notas lançadas neste ano.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <caption className="sr-only">
                Notas de {aba.anoResidente} por quadrimestre e média anual de cada dimensão
              </caption>
              <thead className="border-b border-line text-xs text-ink-secondary">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">Quadrimestre</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Prova do Coordenador</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Prova da SBA</th>
                  {DIMENSOES.map((d) => (
                    <th key={d} scope="col" className="px-3 py-2 text-right font-semibold text-navy">
                      {ROTULO_DIMENSAO[d]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {aba.linhas.map((l) => (
                  <tr key={l.quadrimestre} className="border-b border-line">
                    <th scope="row" className="py-3 pr-3 text-left font-medium text-navy">
                      {rotuloQuadrimestre(l.quadrimestre)}
                    </th>
                    <td className="px-3 py-3 text-right">
                      <Nota valor={l.notas?.provaCoordenador ?? null} minima={notaMinima} />
                    </td>
                    <td className="px-3 py-3 text-right">
                      <Nota valor={l.notas?.provaSba ?? null} minima={notaMinima} />
                    </td>
                    {DIMENSOES.map((d) => (
                      <td key={d} className="px-3 py-3 text-right">
                        <Nota valor={l.dimensoes[d]} minima={notaMinima} forte />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-bg">
                  <th scope="row" className="rounded-l-lg py-3 pl-3 pr-3 text-left font-semibold text-navy">
                    Média anual
                  </th>
                  <td className="px-3 py-3" />
                  <td className="px-3 py-3" />
                  {DIMENSOES.map((d) => {
                    const m = aba.medias[d];
                    return (
                      <td key={d} className="px-3 py-3 text-right last:rounded-r-lg">
                        <Nota valor={m.media} minima={notaMinima} forte />
                        {m.quantidade > 0 && m.quantidade < 3 && (
                          <div className="text-[11px] text-ink-muted">parcial: {m.quantidade} de 3</div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        <p className="mt-4 text-xs text-ink-muted">
          A Teórica é a média da Prova do Coordenador e da Prova da SBA. Notas abaixo de {formatarNota(notaMinima)}{" "}
          aparecem em <span className="font-semibold text-danger">vermelho</span>.
        </p>
      </div>
    </section>
  );
}
