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
 * Linha do tempo gráfica com as 11 etapas. Cada etapa é um botão: ao escolher uma, o painel abaixo mostra
 * os detalhes. Só a coordenação e o orientador conduzem as etapas (concluir, em andamento, não se aplica,
 * reabrir) e definem a data prevista; os demais participantes acompanham.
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
    <div>
      <ol className="linha-tempo" aria-label="Etapas do trabalho">
        {passos.map((p, i) => (
          <li
            key={p.etapa}
            data-estado={p.estado}
            data-atrasada={p.atrasada}
            aria-current={p.estado === "IN_PROGRESS" ? "step" : undefined}
          >
            <button
              type="button"
              onClick={() => {
                setSelecionada(p.etapa);
                setMensagem(null);
              }}
              aria-pressed={selecionada === p.etapa}
              aria-label={`${ROTULO_ETAPA[p.etapa]}: ${p.atrasada ? "atrasada" : ROTULO_ESTADO[p.estado].toLowerCase()}`}
              className={`etapa-botao rounded-lg ${selecionada === p.etapa ? "etapa-selecionada" : ""}`}
            >
              <span className="etapa-no" aria-hidden="true">
                {p.atrasada ? (
                  <AlertTriangle size={16} strokeWidth={2.2} />
                ) : p.estado === "DONE" ? (
                  <Check size={16} strokeWidth={2.4} />
                ) : p.estado === "SKIPPED" ? (
                  <Minus size={16} strokeWidth={2.4} />
                ) : (
                  i + 1
                )}
              </span>
              <span className="etapa-nome">{ROTULO_ETAPA[p.etapa]}</span>
              <span className="etapa-situacao">{situacaoCurta(p)}</span>
            </button>
          </li>
        ))}
      </ol>

      <div className="mt-5 flex flex-wrap gap-x-5 gap-y-1.5 border-t border-line pt-4 text-xs text-ink-muted" aria-label="Legenda">
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-full border-2 border-navy bg-navy" />Concluída</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-full border-2 border-petrol shadow-[0_0_0_2px_rgb(72_166_166/0.3)]" />Em andamento</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-full border-2 border-danger" />Atrasada</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-full border-2 border-dashed border-ink-muted" />Não se aplica</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-full border-2 border-line" />Pendente</span>
      </div>

      <div className="mt-4 rounded-xl border border-line bg-bg/60 p-4" aria-live="polite">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-navy">{ROTULO_ETAPA[passo.etapa]}</h3>
          <span className={`text-xs font-semibold ${passo.atrasada ? "text-danger" : "text-ink-secondary"}`}>
            {passo.atrasada ? "Atrasada" : ROTULO_ESTADO[passo.estado]}
          </span>
        </div>
        <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          <div className="flex gap-2"><dt className="text-ink-muted">Data prevista:</dt><dd className="text-navy">{passo.prevista ?? "não definida"}</dd></div>
          <div className="flex gap-2"><dt className="text-ink-muted">Concluída em:</dt><dd className="text-navy">{passo.concluida ?? "—"}</dd></div>
        </dl>

        {podeConduzir ? (
          <div className="mt-3 flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              {passo.estado !== "DONE" && (
                <button type="button" disabled={pendente} onClick={() => mudar("DONE")} className={`${BOTAO} border-navy bg-navy text-white hover:bg-navy/90`}>
                  Concluir etapa
                </button>
              )}
              {passo.estado !== "IN_PROGRESS" && (
                <button type="button" disabled={pendente} onClick={() => mudar("IN_PROGRESS")} className={`${BOTAO} border-navy text-navy hover:bg-surface`}>
                  {passo.estado === "DONE" ? "Reabrir" : "Marcar em andamento"}
                </button>
              )}
              {passo.estado !== "SKIPPED" && (
                <button type="button" disabled={pendente} onClick={() => mudar("SKIPPED")} className={`${BOTAO} border-line text-ink-secondary hover:bg-surface`}>
                  Não se aplica
                </button>
              )}
              {passo.estado === "SKIPPED" && (
                <button type="button" disabled={pendente} onClick={() => mudar("PENDING")} className={`${BOTAO} border-line text-ink-secondary hover:bg-surface`}>
                  Voltar a pendente
                </button>
              )}
            </div>
            <div className="flex flex-col gap-1">
                <DataDaEtapa
                  key={`${passo.etapa}-${passo.previstaIso ?? ""}`}
                  inicial={passo.previstaIso ?? ""}
                  pendente={pendente}
                  aoSalvar={salvarData}
                />
                <p className="text-xs text-ink-muted">
                  Etapa com data vencida e não concluída aparece como atrasada no Início de todos os participantes e da coordenação.
                </p>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-xs text-ink-muted">
            A coordenação e o orientador concluem as etapas e definem os prazos. Combine com eles o avanço do trabalho.
          </p>
        )}
        <p role="status" className="mt-2 min-h-5 text-sm">
          {mensagem?.erro && <span className="text-danger">{mensagem.erro}</span>}
          {mensagem?.ok && <span className="text-success">{mensagem.ok}</span>}
        </p>
      </div>
    </div>
  );
}
