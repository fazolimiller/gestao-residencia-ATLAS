"use client";

import { useState } from "react";
import { useFormulario } from "@/lib/use-formulario";
import { publicarNotasEticas } from "@/server/rodadas-acoes";
import { abaixoDoMinimo, formatarNota, lerNota } from "@/lib/desempenho/regras";
import { BotaoPrimario, Erro } from "@/components/ui/campos";

type Linha = {
  id: string;
  nome: string;
  anoResidente: string;
  avaliacoes: number;
  nota: number | null;
  /** Prática provisória calculada (só quando a Avaliação gera as duas notas). */
  pratica: number | null;
  /** Prática que já está no Histórico e se ela veio da Avaliação. */
  praticaAtual: number | null;
  praticaAtualDaAvaliacao: boolean;
};

const diferentes = (a: number | null, b: number | null) =>
  a === null || b === null ? a !== b : Math.round(a * 100) !== Math.round(b * 100);

/**
 * Conferência das notas da Avaliação antes de ir ao Histórico: a Ético-profissional e, enquanto for
 * provisória, a Prática. Campo vazio = usa a nota calculada. Nota diferente da calculada exige
 * justificativa (vai para a auditoria).
 */
export function PublicarNotasEticas({
  rodadaId,
  linhas,
  dividida,
  jaPublicadas,
  notaMinima,
}: {
  rodadaId: string;
  linhas: Linha[];
  dividida: boolean;
  jaPublicadas: boolean;
  notaMinima: number;
}) {
  const [estado, enviar, pendente] = useFormulario(publicarNotasEticas.bind(null, rodadaId), {});

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      {dividida && <input type="hidden" name="dividida" value="sim" />}
      <p className="text-ink-secondary">
        Deixe o campo vazio para usar a nota calculada. Se alterar uma nota, escreva a justificativa: ela fica
        registrada na auditoria.
      </p>
      {dividida && (
        <section aria-labelledby="publicar-pratica">
          <h3 id="publicar-pratica" className="mb-1 text-sm font-semibold text-navy">
            Prática (provisória, perguntas psicomotoras)
          </h3>
          <TabelaNotas linhas={linhas} dimensao="pratica" notaMinima={notaMinima} />
        </section>
      )}
      <section aria-labelledby="publicar-etica">
        <h3 id="publicar-etica" className={dividida ? "mb-1 text-sm font-semibold text-navy" : "sr-only"}>
          Ético-profissional
        </h3>
        <TabelaNotas linhas={linhas} dimensao="etica" notaMinima={notaMinima} />
      </section>
      <div aria-live="polite">
        <Erro mensagem={estado.erro} />
        {estado.ok && (
          <p role="status" className="text-sm text-success">
            {estado.ok}
          </p>
        )}
      </div>
      <div className="max-w-xs">
        <BotaoPrimario pendente={pendente}>
          {pendente ? "Publicando..." : jaPublicadas ? "Publicar novamente no Histórico" : "Publicar no Histórico"}
        </BotaoPrimario>
      </div>
    </form>
  );
}

function TabelaNotas({ linhas, dimensao, notaMinima }: { linhas: Linha[]; dimensao: "etica" | "pratica"; notaMinima: number }) {
  const [ajustes, setAjustes] = useState<Record<string, string>>({});
  const pratica = dimensao === "pratica";
  const sufixo = pratica ? "-pratica" : "";
  const nomeNota = pratica ? "Nota Prática final" : "Nota final";

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-left text-sm">
        <caption className="sr-only">Notas {pratica ? "Prática" : "Ético-profissional"} calculadas e ajustes</caption>
        <thead className="border-b border-line text-xs text-ink-secondary">
          <tr>
            <th scope="col" className="py-2 pr-3 font-medium">Residente</th>
            <th scope="col" className="px-2 py-2 text-right font-medium">Avaliações</th>
            <th scope="col" className="px-2 py-2 text-right font-medium">Calculada</th>
            <th scope="col" className="px-2 py-2 font-medium">Nota final</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => {
            const calculada = pratica ? l.pratica : l.nota;
            const texto = (ajustes[l.id] ?? "").trim();
            const lida = texto === "" ? null : lerNota(texto);
            const ajustada = lida !== null && diferentes(lida, calculada);
            const final = lida ?? calculada;
            const substitui = pratica && l.praticaAtual !== null && final !== null && diferentes(final, l.praticaAtual);
            return (
              <tr key={l.id} className="border-b border-line align-top last:border-0">
                <th scope="row" className="py-2 pr-3 text-left font-medium text-navy">
                  {l.nome} <span className="font-normal text-ink-muted">· {l.anoResidente}</span>
                </th>
                <td className="px-2 py-2 text-right tabular-nums">{l.avaliacoes}</td>
                <td className="px-2 py-2 text-right tabular-nums">
                  {calculada === null ? (
                    <span className="text-ink-muted">sem nota</span>
                  ) : (
                    <span className={abaixoDoMinimo(calculada, notaMinima) ? "font-semibold text-danger" : "text-navy"}>
                      {formatarNota(calculada)}
                    </span>
                  )}
                </td>
                <td className="px-2 py-2">
                  <label htmlFor={`nota${sufixo}:${l.id}`} className="sr-only">
                    {nomeNota} de {l.nome}
                  </label>
                  <input
                    id={`nota${sufixo}:${l.id}`}
                    name={`nota${sufixo}:${l.id}`}
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder={calculada === null ? "—" : formatarNota(calculada)}
                    value={ajustes[l.id] ?? ""}
                    onChange={(e) => setAjustes((a) => ({ ...a, [l.id]: e.target.value }))}
                    className="w-24 rounded-lg border border-line bg-surface px-2 py-1.5 text-right text-sm tabular-nums"
                  />
                  {ajustada && (
                    <div className="mt-1.5">
                      <label htmlFor={`justificativa${sufixo}:${l.id}`} className="block text-xs font-medium text-warning">
                        Justificativa do ajuste {pratica ? "da Prática " : ""}de {l.nome}
                      </label>
                      <textarea
                        id={`justificativa${sufixo}:${l.id}`}
                        name={`justificativa${sufixo}:${l.id}`}
                        rows={2}
                        maxLength={500}
                        required
                        className="mt-1 block w-64 rounded-lg border border-line bg-surface px-2 py-1.5 text-xs"
                      />
                    </div>
                  )}
                  {substitui && (
                    <label className="mt-1.5 flex max-w-64 items-start gap-1.5 text-xs text-ink-secondary">
                      {/* Já veio da Avaliação: marcada. Digitada pela coordenação: só substitui se marcar. */}
                      <input
                        type="checkbox"
                        name={`substituir-pratica:${l.id}`}
                        value="sim"
                        defaultChecked={l.praticaAtualDaAvaliacao}
                        className="mt-0.5 h-3.5 w-3.5 accent-petrol"
                      />
                      <span>
                        Substituir a Prática {formatarNota(l.praticaAtual!)} já lançada<span className="sr-only"> de {l.nome}</span>
                      </span>
                    </label>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
