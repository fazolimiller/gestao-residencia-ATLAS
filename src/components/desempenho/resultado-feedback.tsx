import { formatarData } from "@/lib/datas";
import { abaixoDoMinimo, formatarNota } from "@/lib/desempenho/regras";
import type { ResultadoAnonimo } from "@/lib/desempenho/rodadas-consultas";

/** Nota de 0 a 10 com barra; abaixo da nota mínima fica em vermelho, como nas notas dos residentes. */
export function NotaComBarra({ valor, minima }: { valor: number | null; minima: number }) {
  if (valor === null) return <span className="text-ink-muted">—</span>;
  const baixa = abaixoDoMinimo(valor, minima);
  return (
    <span className="flex items-center justify-end gap-2">
      <span className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-bg sm:block" aria-hidden="true">
        <span
          className={`block h-full rounded-full ${baixa ? "bg-danger" : "bg-petrol"}`}
          style={{ width: `${valor * 10}%` }}
        />
      </span>
      <span className={`tabular-nums ${baixa ? "font-semibold text-danger" : "font-semibold text-navy"}`}>
        {formatarNota(valor)}
        {baixa && <span className="sr-only"> (abaixo da nota mínima)</span>}
      </span>
    </span>
  );
}

export function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`;
}

/**
 * Resultado anônimo do Feedback de uma pessoa do staff: nota de cada pergunta e geral (0 a 10, as
 * respostas de 1 a 5 normalizadas) e as respostas abertas, só das respostas aprovadas pela
 * coordenação. Nunca mostra quem respondeu. Com `coordenacao`, mostra também quantas respostas
 * aguardam julgamento e quantas foram invalidadas.
 */
export function ResultadoFeedback({
  dimensoes,
  resultado,
  notaMinima,
  coordenacao = false,
}: {
  dimensoes: string[];
  resultado: ResultadoAnonimo;
  notaMinima: number;
  coordenacao?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
      <table className="w-full text-sm">
        <caption className="sr-only">Nota de cada pergunta, de 0 a 10</caption>
        <tbody>
          {dimensoes.map((d, i) => (
            <tr key={d} className="border-b border-line">
              <th scope="row" className="py-2 pr-3 text-left font-medium text-navy">
                {d}
              </th>
              <td className="py-2 text-right">
                <NotaComBarra valor={resultado.medias[i] ?? null} minima={notaMinima} />
              </td>
            </tr>
          ))}
          <tr>
            <th scope="row" className="py-2 pr-3 text-left font-semibold text-navy">
              Nota geral
            </th>
            <td className="py-2 text-right">
              <NotaComBarra valor={resultado.geral} minima={notaMinima} />
            </td>
          </tr>
        </tbody>
      </table>
      <p className="text-xs text-ink-muted">
        {plural(resultado.respostas, "resposta considerada", "respostas consideradas")}
        {resultado.naoAvaliaram > 0 && ` · ${plural(resultado.naoAvaliaram, "optou", "optaram")} por não avaliar`}
        {coordenacao && resultado.aguardando > 0 && ` · ${plural(resultado.aguardando, "aguarda", "aguardam")} julgamento`}
        {coordenacao && resultado.invalidadas > 0 && ` · ${plural(resultado.invalidadas, "invalidada", "invalidadas")}`}
        {" "}· notas de 0 a 10 (respostas de 1 a 5 normalizadas: 1 = 0; 3 = 5; 5 = 10; &quot;Não observei&quot; não
        entra na média).
      </p>
      {resultado.abertas.map((pergunta) => (
        <div key={pergunta.titulo}>
          <h4 className="text-sm font-semibold text-navy">{pergunta.titulo}</h4>
          {pergunta.textos.length === 0 ? (
            <p className="mt-1 text-xs text-ink-muted">Nenhuma resposta.</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-2">
              {pergunta.textos.map((t) => (
                <li key={t.id} className="rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm">
                  <p className="whitespace-pre-line text-ink [overflow-wrap:anywhere]">{t.texto}</p>
                  <p className="mt-1 text-[11px] text-ink-muted">Anônimo · {formatarData(t.data)}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}
