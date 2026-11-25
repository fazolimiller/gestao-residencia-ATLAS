"use client";

import { useEffect, useId, useRef } from "react";

/**
 * Janela de confirmação acessível (elemento <dialog> nativo: foco preso, Esc fecha).
 * Controlada por quem usa: `aberto` liga e desliga.
 */
export function DialogoConfirmacao({
  aberto,
  titulo,
  mensagem,
  confirmarRotulo = "Confirmar",
  perigo = false,
  pendente = false,
  erro,
  aoConfirmar,
  aoCancelar,
}: {
  aberto: boolean;
  titulo: string;
  mensagem: string;
  confirmarRotulo?: string;
  perigo?: boolean;
  pendente?: boolean;
  erro?: string;
  aoConfirmar: () => void;
  aoCancelar: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (aberto && !dialogo.open) dialogo.showModal();
    if (!aberto && dialogo.open) dialogo.close();
  }, [aberto]);

  return (
    <dialog
      ref={ref}
      onClose={aoCancelar}
      aria-labelledby={`${id}-titulo`}
      aria-describedby={`${id}-mensagem`}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-lg border border-line bg-surface p-6 text-ink shadow-lg backdrop:bg-navy/40"
    >
      <h2 id={`${id}-titulo`} className="text-lg font-semibold text-navy">
        {titulo}
      </h2>
      <p id={`${id}-mensagem`} className="mt-2 text-sm text-ink-secondary">
        {mensagem}
      </p>
      {erro && (
        <p role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
          {erro}
        </p>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <button
          type="button"
          onClick={aoCancelar}
          disabled={pendente}
          className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-bg disabled:opacity-60"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={aoConfirmar}
          disabled={pendente}
          className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${
            perigo ? "bg-danger hover:bg-danger/90" : "bg-navy hover:bg-navy/90"
          }`}
        >
          {pendente ? "Aguarde..." : confirmarRotulo}
        </button>
      </div>
    </dialog>
  );
}
