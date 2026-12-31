import type { ReactNode } from "react";
import Link from "next/link";
import {
  DIMENSOES,
  ROTULO_DIMENSAO,
  type AbaHistorico,
  type AnoResidente,
  type Dimensao,
  type LinhaQuadrimestre,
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

/** Nota de uma dimensão no quadrimestre; com recuperação, mostra as duas notas (vale a da recuperação). */
function NotaDimensao({ linha, dimensao, minima }: { linha: LinhaQuadrimestre; dimensao: Dimensao; minima: number }) {
  const recuperacao = linha.recuperacoes[dimensao];
  return (
    <>
      <Nota valor={linha.dimensoes[dimensao]} minima={minima} forte />
      {recuperacao && (
        <div className="text-[11px] text-ink-secondary">
          Inicial <Nota valor={linha.iniciais[dimensao]} minima={minima} /> ·{" "}
          {recuperacao.nota === null ? (
            "recuperação pendente"
          ) : (
            <>
              Recuperação <Nota valor={recuperacao.nota} minima={minima} />
            </>
          )}
        </div>
      )}
    </>
  );
}

/**
 * Histórico de notas de um residente em três abas (R1, R2 e R3). As abas são links, para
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
          <>
          {/* Celular: um cartão por quadrimestre (provas, depois as três dimensões) e a média do ano no fim. */}
          <ul className="mt-4 flex flex-col gap-3 md:hidden">
            {aba.linhas.map((l) => (
              <li key={l.quadrimestre} className="overflow-hidden rounded-xl border border-line">
                <h3 className="border-b border-line bg-bg/60 px-4 py-2.5 text-sm font-semibold text-navy">{rotuloQuadrimestre(l.quadrimestre)}</h3>
                {l.notas === null ? (
                  <p className="px-4 py-3 text-sm text-ink-muted">Notas ainda não lançadas.</p>
                ) : (
                  <dl className="text-sm">
                    <LinhaNota rotulo="Prova do Coordenador" secundaria>
                      <Nota valor={l.notas.provaCoordenador ?? null} minima={notaMinima} />
                    </LinhaNota>
                    <LinhaNota rotulo="Prova da SBA" secundaria>
                      <Nota valor={l.notas.provaSba ?? null} minima={notaMinima} />
                    </LinhaNota>
                    {DIMENSOES.map((d) => (
                      <LinhaNota key={d} rotulo={ROTULO_DIMENSAO[d]}>
                        <NotaDimensao linha={l} dimensao={d} minima={notaMinima} />
                      </LinhaNota>
                    ))}
                  </dl>
                )}
              </li>
            ))}
            <li className="overflow-hidden rounded-xl border border-line bg-bg">
              <h3 className="border-b border-line px-4 py-2.5 text-sm font-semibold text-navy">Média anual</h3>
              <dl className="text-sm">
                {DIMENSOES.map((d) => {
                  const m = aba.medias[d];
                  return (
                    <LinhaNota key={d} rotulo={ROTULO_DIMENSAO[d]}>
                      <Nota valor={m.media} minima={notaMinima} forte />
                      {m.quantidade > 0 && m.quantidade < 3 && <span className="ml-2 text-[11px] text-ink-muted">parcial: {m.quantidade} de 3</span>}
                    </LinhaNota>
                  );
                })}
              </dl>
            </li>
          </ul>

          <div className="mt-4 hidden overflow-x-auto md:block">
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
                        <NotaDimensao linha={l} dimensao={d} minima={notaMinima} />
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
          </>
        )}

        <p className="mt-4 text-xs text-ink-muted">
          <span className="hidden md:inline">A Teórica é a média da Prova do Coordenador e da Prova da SBA. </span>
          {aba.linhas.some((l) => l.praticaDaAvaliacao) && (
            <>
              A Prática vem das perguntas psicomotoras da Avaliação (<strong>provisório</strong>, até o checklist da Avaliação
              Prática) e a Ético-profissional, das demais perguntas.{" "}
            </>
          )}
          Notas abaixo de {formatarNota(notaMinima)}{" "}
          aparecem em <span className="font-semibold text-danger">vermelho</span>. Quando há recuperação, a nota dela substitui a
          inicial.
        </p>
      </div>
    </section>
  );
}

/** Uma linha do cartão de notas no celular: rótulo à esquerda, nota à direita. */
function LinhaNota({ rotulo, secundaria = false, children }: { rotulo: string; secundaria?: boolean; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-line px-4 py-2.5 first:border-t-0">
      <dt className={secundaria ? "text-ink-secondary" : "font-medium text-navy"}>{rotulo}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}
