"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, MessageSquareText } from "lucide-react";
import type { Julgamento } from "@/lib/desempenho/rodadas";

/** Faixa à esquerda e fundo de cada situação (a situação também aparece em texto, no selo). */
const ESTILO: Record<Julgamento, string> = {
  PENDING: "border-line shadow-[inset_3px_0_0_var(--atlas-warning)]",
  APPROVED: "border-line",
  INVALIDATED: "border-line bg-bg/60 shadow-[inset_3px_0_0_var(--atlas-danger)]",
};

/**
 * Uma resposta (Feedback ou Avaliação) numa linha: marcador, quem foi avaliado (e, na Avaliação, quem
 * avaliou), a nota da resposta e o começo do texto, com Aprovar e Invalidar (ou a situação) à direita.
 * Clicar na linha abre a resposta inteira.
 */
export function LinhaResposta({
  id,
  rotulo,
  marcador,
  titulo,
  subtitulo,
  nota,
  trecho,
  julgamento,
  lateral,
  children,
}: {
  id: string;
  /** Nome da linha para leitores de tela (ex.: "Resposta 3" ou "Avaliação de Fulano para Beltrano"). */
  rotulo: string;
  /** Número da resposta ou as iniciais de quem avaliou. */
  marcador: ReactNode;
  titulo: ReactNode;
  subtitulo?: ReactNode;
  /** Nota da resposta, já formatada, e se está abaixo da nota mínima. Nula = sem nota (só N/A). */
  nota: { texto: string; legenda: string; baixa: boolean } | null;
  trecho: string | null;
  julgamento: Julgamento;
  /** Botões de julgamento ou a situação da resposta. */
  lateral: ReactNode;
  /** A resposta inteira, mostrada ao abrir. */
  children: ReactNode;
}) {
  const [aberta, setAberta] = useState(false);
  const idConteudo = `resposta-${id}`;

  return (
    <article aria-label={rotulo} className={`rounded-xl border bg-surface transition-colors ${ESTILO[julgamento]}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 sm:flex-nowrap">
        <button
          type="button"
          onClick={() => setAberta(!aberta)}
          aria-expanded={aberta}
          aria-controls={idConteudo}
          aria-label={trecho ? `${rotulo}: ${trecho}` : rotulo}
          title={aberta ? "Fechar a resposta" : "Abrir a resposta inteira"}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg py-0.5 text-left text-[13px] hover:bg-bg/70"
        >
          <ChevronDown
            size={16}
            aria-hidden="true"
            className={`shrink-0 text-ink-muted transition-transform motion-reduce:transition-none ${aberta ? "rotate-180" : ""}`}
          />
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-bg text-[11px] font-semibold text-navy ring-1 ring-inset ring-line"
            aria-hidden="true"
          >
            {marcador}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold text-navy">{titulo}</span>
            {subtitulo && <span className="block truncate text-xs text-ink-secondary">{subtitulo}</span>}
            <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-ink-muted">
              {trecho ? (
                <>
                  <MessageSquareText size={13} aria-hidden="true" className="shrink-0 text-petrol-text" />
                  <span className="truncate text-ink-secondary">{trecho}</span>
                </>
              ) : (
                <span>Sem texto escrito</span>
              )}
            </span>
          </span>
          <span className="flex shrink-0 flex-col items-end leading-tight">
            {nota ? (
              <>
                <span className={`text-base font-semibold tabular-nums ${nota.baixa ? "text-danger" : "text-navy"}`}>
                  {nota.texto}
                  {nota.baixa && <span className="sr-only"> (abaixo da nota mínima)</span>}
                </span>
                <span className="text-[11px] text-ink-muted">{nota.legenda}</span>
              </>
            ) : (
              <span className="text-xs text-ink-muted">só N/A</span>
            )}
          </span>
        </button>
        <div className="flex w-full shrink-0 flex-wrap items-center justify-end gap-2 sm:w-auto">{lateral}</div>
      </div>
      {aberta && (
        <div id={idConteudo} className="border-t border-line px-4 pb-4 pt-3">
          {children}
        </div>
      )}
    </article>
  );
}
