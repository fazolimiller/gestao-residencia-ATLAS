"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, MessageSquareText } from "lucide-react";

/**
 * Uma resposta do Feedback numa linha: número, pessoa avaliada, nota geral e começo do texto, com
 * Aprovar e Invalidar (ou a situação) à direita. Clicar na linha abre a resposta inteira.
 */
export function LinhaResposta({
  numero,
  alvo,
  geral,
  trecho,
  pendente,
  lateral,
  children,
}: {
  numero: number;
  alvo: string;
  /** Nota geral desta resposta (0 a 10), já formatada, ou nulo se só houve N/A. */
  geral: string | null;
  trecho: string | null;
  pendente: boolean;
  /** Botões de julgamento ou a situação da resposta. */
  lateral: ReactNode;
  /** A resposta inteira, mostrada ao abrir. */
  children: ReactNode;
}) {
  const [aberta, setAberta] = useState(false);
  const id = `resposta-${numero}`;

  return (
    <article
      aria-label={`Resposta ${numero}`}
      className={`rounded-xl border bg-surface ${pendente ? "border-warning/50 shadow-[inset_3px_0_0_var(--atlas-warning)]" : "border-line"}`}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setAberta(!aberta)}
          aria-expanded={aberta}
          aria-controls={id}
          title={aberta ? "Fechar a resposta" : "Abrir a resposta inteira"}
          className="flex min-w-0 flex-1 items-start gap-2.5 rounded-lg py-1 text-left text-[13px]"
        >
          <ChevronDown size={16} aria-hidden="true" className={`mt-0.5 shrink-0 text-ink-muted transition-transform ${aberta ? "rotate-180" : ""}`} />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-semibold text-navy">Resposta {numero}</span>
              <span className="text-ink-secondary">· {alvo}</span>
              <span className="tabular-nums text-ink-secondary">· {geral === null ? "só N/A" : `geral ${geral}`}</span>
            </span>
            <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-ink-muted">
              {trecho ? (
                <>
                  <MessageSquareText size={13} aria-hidden="true" className="shrink-0" />
                  <span className="truncate">{trecho}</span>
                </>
              ) : (
                <span>Sem texto escrito</span>
              )}
            </span>
          </span>
        </button>
        <div className="flex shrink-0 items-center gap-2">{lateral}</div>
      </div>
      {aberta && (
        <div id={id} className="border-t border-line px-4 pb-4 pt-3">
          {children}
        </div>
      )}
    </article>
  );
}
