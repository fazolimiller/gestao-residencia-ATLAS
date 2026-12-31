import { gruposPorSecao, partesDaDescricao } from "@/lib/desempenho/formularios";
import type { DimensaoResultado } from "@/lib/desempenho/rodadas-consultas";
import { NotaComBarra } from "./resultado-feedback";

/**
 * Nota de cada pergunta para quem foi avaliado, organizada como no formulário: títulos das seções e,
 * em cada pergunta, a descrição (primeira linha como texto e as seguintes como itens).
 */
export function NotasPorPergunta({
  perguntas,
  medias,
  notaMinima,
  legenda,
  rodape,
  notaDoGrupo,
}: {
  perguntas: DimensaoResultado[];
  /** Nota de cada pergunta, na mesma ordem (nula = sem nota). */
  medias: (number | null)[];
  notaMinima: number;
  /** Texto para leitores de tela (o que são as notas). */
  legenda: string;
  /** Linhas extras no fim da tabela (ex.: a nota geral). */
  rodape?: React.ReactNode;
  /** Nota gerada por um grupo de perguntas (posição do grupo), mostrada ao lado do título da seção. */
  notaDoGrupo?: (grupo: number) => { rotulo: string; valor: string } | null;
}) {
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">{legenda}</caption>
      {gruposPorSecao(perguntas).map((grupo, g) => {
        const nota = notaDoGrupo?.(g);
        return (
          <tbody key={`${g}-${grupo.secao ?? ""}`}>
          {grupo.secao && (
            <tr>
              <th
                scope="colgroup"
                colSpan={2}
                className={`border-b border-line pb-1.5 text-left text-[12px] font-semibold uppercase tracking-wider text-petrol-text ${g > 0 ? "pt-5" : "pt-1"}`}
              >
                <span className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
                  <span>{grupo.secao}</span>
                  {nota && (
                    <span className="whitespace-nowrap rounded-full bg-active px-2.5 py-1 normal-case tracking-normal">
                      {nota.rotulo}: <strong className="tabular-nums">{nota.valor}</strong>
                    </span>
                  )}
                </span>
              </th>
            </tr>
          )}
          {grupo.perguntas.map(({ pergunta: p, indice: i }) => {
            const { texto, itens } = partesDaDescricao(p.descricao);
            return (
              <tr key={`${i}-${p.titulo}`} className="border-b border-line align-top">
                <th scope="row" className="py-2.5 pr-3 text-left font-normal">
                  <span className="block font-medium text-navy">{p.titulo}</span>
                  {texto && <span className="mt-0.5 block text-xs text-ink-secondary">{texto}</span>}
                  {itens.length > 0 && (
                    <ul className="mt-1 list-disc pl-5 text-xs text-ink-secondary">
                      {itens.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  )}
                </th>
                <td className="whitespace-nowrap py-2.5 text-right">
                  <NotaComBarra valor={medias[i] ?? null} minima={notaMinima} />
                </td>
              </tr>
            );
          })}
          </tbody>
        );
      })}
      {rodape && <tbody>{rodape}</tbody>}
    </table>
  );
}
