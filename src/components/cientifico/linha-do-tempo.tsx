"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, Check, Minus } from "lucide-react";
import { CampoData } from "@/components/ui/campo-data";
import { definirDataDaEtapa, mudarEtapa } from "@/server/cientifico-acoes";
import { ROTULO_ESTADO, ROTULO_ETAPA, type Etapa, type EstadoEtapa } from "@/lib/cientifico/regras";

export type PassoTela = {
  etapa: Etapa;
  estado: EstadoEtapa;
  atrasada: boolean;
  /** dd/mm/aaaa */
  prevista: string | null;
  /** aaaa-mm-dd, para o campo de data */
  previstaIso: string | null;
  concluida: string | null;
};

function situacaoCurta(p: PassoTela): string {
  if (p.atrasada) return `Atrasada${p.prevista ? ` · ${p.prevista.slice(0, 5)}` : ""}`;
  if (p.estado === "DONE") return `Concluída${p.concluida ? ` · ${p.concluida.slice(0, 5)}` : ""}`;
  if (p.estado === "PENDING" && p.prevista) return `Prevista ${p.prevista.slice(0, 5)}`;
  return ROTULO_ESTADO[p.estado];
}

const BOTAO = "rounded-lg border px-3 py-1.5 text-sm font-medium disabled:opacity-60";

/** Data prevista da etapa com botão de salvar (só coordenação e orientador definem prazos). */
function DataDaEtapa({
  inicial,
  pendente,
  aoSalvar,
}: {
  inicial: string;
  pendente: boolean;
  aoSalvar: (iso: string) => void;
}) {
  const [data, setData] = useState(inicial);
  const mudou = data !== inicial;
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (mudou) aoSalvar(data);
      }}
    >
      <div>
        <label htmlFor="data-etapa" className="block text-xs font-medium text-navy">
          Data prevista da etapa
        </label>
        <CampoData
          id="data-etapa"
          value={data}
          onChange={setData}
          disabled={pendente}
          className="mt-1 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm text-ink"
        />
      </div>
      <button type="submit" disabled={pendente || !mudou} className={`${BOTAO} border-navy bg-navy text-white hover:bg-navy/90`}>
        {pendente ? "Salvando..." : "Salvar data"}
      </button>
      {inicial && (
        <button
          type="button"
          disabled={pendente}
          onClick={() => aoSalvar("")}
          className={`${BOTAO} border-line text-ink-secondary hover:bg-surface`}
        >
          Remover data
        </button>
      )}
    </form>
  );
}

/**
 * Linha do tempo vertical com as 11 etapas. Cada etapa é um botão; a escolhida (no início, a etapa atual)
 * abre logo abaixo com a data prevista, a data de conclusão e as ações. Só a coordenação e o orientador
 * conduzem as etapas (concluir, em andamento, não se aplica, reabrir) e definem a data prevista; os demais
 * participantes acompanham.
 */
export function LinhaDoTempo({
  projetoId,
  passos,
  podeConduzir,
}: {
  projetoId: string;
  passos: PassoTela[];
  podeConduzir: boolean;
}) {
  const inicial = passos.find((p) => p.estado === "IN_PROGRESS")?.etapa ?? passos.find((p) => p.estado === "PENDING")?.etapa ?? passos[0].etapa;
  const [selecionada, setSelecionada] = useState<Etapa>(inicial);
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<{ erro?: string; ok?: string } | null>(null);
  const passo = passos.find((p) => p.etapa === selecionada) ?? passos[0];

  function mudar(estado: EstadoEtapa) {
    iniciar(async () => setMensagem(await mudarEtapa(projetoId, passo.etapa, estado)));
  }

  function salvarData(valor: string) {
    iniciar(async () => setMensagem(await definirDataDaEtapa(projetoId, passo.etapa, valor)));
  }

  return (
    <ol aria-label="Etapas do trabalho" className="flex flex-col">
      {passos.map((p, i) => {
        const aberta = selecionada === p.etapa;
        const ultima = i === passos.length - 1;
        const feita = p.estado === "DONE";
        const atual = p.estado === "IN_PROGRESS";
        const pulada = p.estado === "SKIPPED";
        return (
          <li
            key={p.etapa}
            aria-current={atual ? "step" : undefined}
            className={`relative grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 rounded-xl ${aberta ? "-mx-3 bg-active/60 px-3 pt-2" : ""}`}
          >
            {!ultima && (
              <span
                aria-hidden="true"
                className={`absolute bottom-0 top-8 w-0 border-l-2 ${aberta ? "left-[25px]" : "left-[13px]"} ${
                  feita ? "border-navy" : pulada ? "border-dashed border-ink-muted/50" : "border-line"
                }`}
              />
            )}
            <span
              aria-hidden="true"
              className={`relative z-[1] mt-0.5 grid h-7 w-7 place-items-center rounded-full border-2 text-[11px] font-bold ${
                p.atrasada
                  ? "border-danger bg-surface text-danger"
                  : feita
                    ? "border-navy bg-navy text-white"
                    : atual
                      ? "border-petrol bg-surface text-petrol-text shadow-[0_0_0_4px_rgb(72_166_166/0.2)]"
                      : pulada
                        ? "border-dashed border-ink-muted/70 bg-surface text-ink-muted"
                        : "border-line bg-surface text-ink-muted"
              }`}
            >
              {p.atrasada ? <AlertTriangle size={14} strokeWidth={2.2} /> : feita ? <Check size={14} strokeWidth={2.6} /> : pulada ? <Minus size={14} strokeWidth={2.6} /> : i + 1}
            </span>
            <div className="min-w-0 pb-4">
              <button
                type="button"
                onClick={() => {
                  setSelecionada(p.etapa);
                  setMensagem(null);
                }}
                aria-expanded={aberta}
                aria-label={`${ROTULO_ETAPA[p.etapa]}: ${p.atrasada ? "atrasada" : ROTULO_ESTADO[p.estado].toLowerCase()}`}
                className="flex w-full items-baseline justify-between gap-3 rounded-md pt-1 text-left"
              >
                <span
                  className={`text-[13.5px] font-semibold ${pulada ? "text-ink-muted line-through" : p.atrasada ? "text-danger" : "text-navy"} ${
                    aberta ? "" : "hover:underline"
                  }`}
                >
                  {ROTULO_ETAPA[p.etapa]}
                </span>
                <span className={`shrink-0 text-xs ${p.atrasada ? "font-semibold text-danger" : "text-ink-muted"}`}>{situacaoCurta(p)}</span>
              </button>

              {aberta && (
                <div className="mt-2.5" aria-live="polite">
                  <dl className="grid gap-x-6 gap-y-1 text-[13px] sm:grid-cols-2">
                    <div className="flex gap-2">
                      <dt className="text-ink-muted">Data prevista:</dt>
                      <dd className="text-navy">{p.prevista ?? "não definida"}</dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="text-ink-muted">Concluída em:</dt>
                      <dd className="text-navy">{p.concluida ?? "—"}</dd>
                    </div>
                  </dl>
                  {podeConduzir ? (
                    <div className="mt-3 flex flex-col gap-3">
                      <div className="flex flex-wrap gap-2">
                        {p.estado !== "DONE" && (
                          <button type="button" disabled={pendente} onClick={() => mudar("DONE")} className={`${BOTAO} border-navy bg-navy text-white hover:bg-navy/90`}>
                            Concluir etapa
                          </button>
                        )}
                        {p.estado !== "IN_PROGRESS" && (
                          <button type="button" disabled={pendente} onClick={() => mudar("IN_PROGRESS")} className={`${BOTAO} border-navy bg-surface text-navy hover:bg-bg`}>
                            {p.estado === "DONE" ? "Reabrir" : "Marcar em andamento"}
                          </button>
                        )}
                        {p.estado !== "SKIPPED" && (
                          <button type="button" disabled={pendente} onClick={() => mudar("SKIPPED")} className={`${BOTAO} border-line bg-surface text-ink-secondary hover:bg-bg`}>
                            Não se aplica
                          </button>
                        )}
                        {p.estado === "SKIPPED" && (
                          <button type="button" disabled={pendente} onClick={() => mudar("PENDING")} className={`${BOTAO} border-line bg-surface text-ink-secondary hover:bg-bg`}>
                            Voltar a pendente
                          </button>
                        )}
                      </div>
                      <DataDaEtapa key={`${p.etapa}-${p.previstaIso ?? ""}`} inicial={p.previstaIso ?? ""} pendente={pendente} aoSalvar={salvarData} />
                      <p className="text-xs text-ink-muted">
                        Etapa com data vencida e não concluída aparece como atrasada no Início de todos os participantes e da coordenação.
                      </p>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-ink-muted">
                      A coordenação e o orientador concluem as etapas e definem os prazos. Combine com eles o avanço do trabalho.
                    </p>
                  )}
                  <p role="status" className="mt-2 min-h-5 text-sm">
                    {mensagem?.erro && <span className="text-danger">{mensagem.erro}</span>}
                    {mensagem?.ok && <span className="text-success">{mensagem.ok}</span>}
                  </p>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
