import { rotuloAnoResidencia } from "@/lib/desempenho/regras";
import type { AvaliacaoDoResidente } from "@/lib/desempenho/rodadas";
import type { RodadaResumo } from "@/lib/desempenho/rodadas-consultas";
import { NotaComBarra, plural } from "./resultado-feedback";

/**
 * O que o residente vê da própria Avaliação depois que a coordenação publica as notas: a média de
 * cada pergunta (1 a 10) e os comentários na íntegra. Nunca mostra quem avaliou.
 */
export function AvaliacoesRecebidas({
  itens,
  notaMinima,
}: {
  itens: { rodada: RodadaResumo; perguntas: string[]; resultado: AvaliacaoDoResidente }[];
  notaMinima: number;
}) {
  return (
    <section aria-labelledby="avaliacoes-recebidas" className="rounded-2xl border border-line bg-surface p-6 shadow-card">
      <h2 id="avaliacoes-recebidas" className="text-base font-semibold tracking-tight text-navy">
        Suas avaliações
      </h2>
      <p className="mt-1 text-sm text-ink-secondary">
        Média de cada pergunta e comentários de preceptores e coordenação, sem identificar quem avaliou. Aparecem quando a
        coordenação publica as notas do quadrimestre.
      </p>
      {itens.length === 0 ? (
        <p className="mt-3 text-sm text-ink-muted">Nenhuma avaliação publicada ainda.</p>
      ) : (
        <div className="mt-4 grid gap-6 lg:grid-cols-2">
          {itens.map(({ rodada, perguntas, resultado }) => (
            <div key={rodada.id} className="flex flex-col gap-4 rounded-xl border border-line p-4">
              <h3 className="text-sm font-semibold text-petrol-text">
                {rodada.rotuloPeriodo} · {rotuloAnoResidencia(rodada.anoResidencia)}
              </h3>
              <table className="w-full text-sm">
                <caption className="sr-only">Média de cada pergunta, de 1 a 10</caption>
                <tbody>
                  {perguntas.map((p, i) => (
                    <tr key={p} className="border-b border-line last:border-0">
                      <th scope="row" className="py-2 pr-3 text-left font-medium text-navy">
                        {p}
                      </th>
                      <td className="py-2 text-right">
                        <NotaComBarra valor={resultado.medias[i] ?? null} minima={notaMinima} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-xs text-ink-muted">
                {plural(resultado.avaliacoes, "avaliação recebida", "avaliações recebidas")} · média simples das notas de 1 a
                10 de cada pergunta (&quot;Não observei&quot; e média mantida de quadrimestre anterior não entram). A nota
                Ético-profissional, ponderada, está na tabela acima.
              </p>
              <div>
                <h4 className="text-sm font-semibold text-navy">Comentários</h4>
                {resultado.comentarios.length === 0 ? (
                  <p className="mt-1 text-xs text-ink-muted">Nenhum comentário.</p>
                ) : (
                  <ul className="mt-2 flex flex-col gap-2">
                    {resultado.comentarios.map((c, i) => (
                      <li key={i} className="rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm">
                        <p className="whitespace-pre-line text-ink [overflow-wrap:anywhere]">{c}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
