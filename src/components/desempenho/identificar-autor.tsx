"use client";

import { useId, useState, useTransition } from "react";
import { identificarAutorFeedback } from "@/server/rodadas-acoes";

/**
 * Identificação do autor de um comentário do Feedback ou de uma ocorrência anônima (coordenação,
 * situação excepcional). Pede justificativa; o servidor registra o acesso na auditoria antes de
 * revelar o nome. Sem `identificar`, usa a do Feedback (`respostaId`).
 */
export function IdentificarAutor({
  respostaId,
  identificar,
}: {
  respostaId?: string;
  /** Ação do servidor já ligada ao registro (ex.: `identificarAutorOcorrencia.bind(null, id)`). */
  identificar?: (justificativa: string) => Promise<{ erro?: string; autor?: string }>;
}) {
  const id = useId();
  const [aberto, setAberto] = useState(false);
  const [justificativa, setJustificativa] = useState("");
  const [resultado, setResultado] = useState<{ erro?: string; autor?: string } | null>(null);
  const [pendente, iniciar] = useTransition();

  if (resultado?.autor) {
    return (
      <p role="status" className="mt-2 rounded-lg border border-warning/40 bg-warning/5 px-2.5 py-1.5 text-xs text-ink">
        Autor: <strong>{resultado.autor}</strong> (acesso registrado na auditoria)
      </p>
    );
  }

  if (!aberto) {
    return (
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="mt-1.5 text-[11px] font-medium text-ink-secondary underline-offset-2 hover:text-navy hover:underline"
      >
        Identificar autor
      </button>
    );
  }

  return (
    <div className="mt-2 rounded-lg border border-line bg-surface p-2.5">
      <label htmlFor={id} className="block text-xs font-medium text-navy">
        Justificativa para identificar o autor (fica registrada na auditoria)
      </label>
      <textarea
        id={id}
        rows={2}
        maxLength={500}
        value={justificativa}
        onChange={(e) => setJustificativa(e.target.value)}
        className="mt-1 block w-full rounded-lg border border-line bg-surface px-2 py-1.5 text-xs"
      />
      {resultado?.erro && (
        <p role="alert" className="mt-1 text-xs text-danger">
          {resultado.erro}
        </p>
      )}
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          disabled={pendente}
          onClick={() =>
            iniciar(async () => {
              setResultado(
                identificar
                  ? await identificar(justificativa)
                  : respostaId
                    ? await identificarAutorFeedback(respostaId, justificativa)
                    : { erro: "Registro não encontrado." },
              );
            })
          }
          className="rounded-lg bg-navy px-3 py-1.5 text-xs font-medium text-white hover:bg-navy/90 disabled:opacity-60"
        >
          {pendente ? "Aguarde..." : "Confirmar e identificar"}
        </button>
        <button
          type="button"
          onClick={() => {
            setAberto(false);
            setResultado(null);
          }}
          className="rounded-lg border border-line px-3 py-1.5 text-xs text-ink-secondary hover:bg-bg"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
