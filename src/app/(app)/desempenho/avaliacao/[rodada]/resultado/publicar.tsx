"use client";

import { useState } from "react";
import { useFormulario } from "@/lib/use-formulario";
import { publicarNotasEticas } from "@/server/rodadas-acoes";
import { abaixoDoMinimo, formatarNota, lerNota } from "@/lib/desempenho/regras";
import { BotaoPrimario, Erro } from "@/components/ui/campos";

type Linha = { id: string; nome: string; anoResidente: string; avaliacoes: number; nota: number | null };

/**
 * Conferência das notas Ético-profissional antes de ir ao Histórico. Campo vazio = usa a nota
 * calculada. Nota diferente da calculada exige justificativa (vai para a auditoria).
 */
export function PublicarNotasEticas({
  rodadaId,
  linhas,
  jaPublicadas,
  notaMinima,
}: {
  rodadaId: string;
  linhas: Linha[];
  jaPublicadas: boolean;
  notaMinima: number;
}) {
  const [estado, enviar, pendente] = useFormulario(publicarNotasEticas.bind(null, rodadaId), {});
  const [ajustes, setAjustes] = useState<Record<string, string>>({});

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <p className="text-ink-secondary">
        Deixe o campo vazio para usar a nota calculada. Se alterar uma nota, escreva a justificativa: ela fica
        registrada na auditoria.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <caption className="sr-only">Notas Ético-profissional calculadas e ajustes</caption>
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
              const texto = (ajustes[l.id] ?? "").trim();
              const lida = texto === "" ? null : lerNota(texto);
              const ajustada =
                lida !== null && (l.nota === null || Math.round(lida * 100) !== Math.round(l.nota * 100));
              return (
                <tr key={l.id} className="border-b border-line align-top last:border-0">
                  <th scope="row" className="py-2 pr-3 text-left font-medium text-navy">
                    {l.nome} <span className="font-normal text-ink-muted">· {l.anoResidente}</span>
                  </th>
                  <td className="px-2 py-2 text-right tabular-nums">{l.avaliacoes}</td>
                  <td className="px-2 py-2 text-right tabular-nums">
                    {l.nota === null ? (
                      <span className="text-ink-muted">sem nota</span>
                    ) : (
                      <span className={abaixoDoMinimo(l.nota, notaMinima) ? "font-semibold text-danger" : "text-navy"}>
                        {formatarNota(l.nota)}
                      </span>
                    )}
                  </td>
                  <td className="px-2 py-2">
                    <label htmlFor={`nota:${l.id}`} className="sr-only">
                      Nota final de {l.nome}
                    </label>
                    <input
                      id={`nota:${l.id}`}
                      name={`nota:${l.id}`}
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder={l.nota === null ? "—" : formatarNota(l.nota)}
                      value={ajustes[l.id] ?? ""}
                      onChange={(e) => setAjustes((a) => ({ ...a, [l.id]: e.target.value }))}
                      className="w-24 rounded-lg border border-line bg-surface px-2 py-1.5 text-right text-sm tabular-nums"
                    />
                    {ajustada && (
                      <div className="mt-1.5">
                        <label htmlFor={`justificativa:${l.id}`} className="block text-xs font-medium text-warning">
                          Justificativa do ajuste de {l.nome}
                        </label>
                        <textarea
                          id={`justificativa:${l.id}`}
                          name={`justificativa:${l.id}`}
                          rows={2}
                          maxLength={500}
                          required
                          className="mt-1 block w-64 rounded-lg border border-line bg-surface px-2 py-1.5 text-xs"
                        />
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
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
