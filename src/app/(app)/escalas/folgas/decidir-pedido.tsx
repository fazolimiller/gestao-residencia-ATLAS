"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { decidirPedido } from "@/server/folgas-acoes";

/** Aprovar ou recusar um pedido. Recusar exige explicar o motivo; aprovar aceita uma observação. */
export function DecidirPedido({ id, nome }: { id: string; nome: string }) {
  const [decisao, setDecisao] = useState<"APPROVED" | "REJECTED" | null>(null);
  const [observacao, setObservacao] = useState("");
  const [erro, setErro] = useState<string | undefined>();
  const [pendente, iniciar] = useTransition();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (decisao && !d.open) d.showModal();
    if (!decisao && d.open) d.close();
  }, [decisao]);

  function fechar() {
    setDecisao(null);
    setObservacao("");
    setErro(undefined);
  }

  function confirmar() {
    if (!decisao) return;
    iniciar(async () => {
      const r = await decidirPedido({ id, decisao, observacao: observacao || undefined });
      if (r.erro) {
        setErro(r.erro);
        return;
      }
      fechar();
    });
  }

  const aprovando = decisao === "APPROVED";

  return (
    <>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setDecisao("APPROVED")}
          className="rounded-md bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy/90"
        >
          Aprovar
        </button>
        <button
          type="button"
          onClick={() => setDecisao("REJECTED")}
          className="rounded-md border border-danger/40 px-4 py-2 text-sm font-medium text-danger hover:bg-danger/5"
        >
          Recusar
        </button>
      </div>

      <dialog
        ref={ref}
        onClose={fechar}
        aria-labelledby={`decisao-titulo-${id}`}
        className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-lg border border-line bg-surface p-6 text-ink shadow-lg backdrop:bg-navy/40"
      >
        <h2 id={`decisao-titulo-${id}`} className="text-lg font-semibold text-navy">
          {aprovando ? "Aprovar pedido" : "Recusar pedido"}
        </h2>
        <p className="mt-1 text-sm text-ink-secondary">
          {nome} será notificado(a) da decisão{aprovando ? "" : " e verá a observação"}.
        </p>
        <label htmlFor={`obs-${id}`} className="mt-4 block text-sm font-medium text-navy">
          {aprovando ? "Observação (opcional)" : "Motivo da recusa (obrigatório)"}
        </label>
        <textarea
          id={`obs-${id}`}
          value={observacao}
          onChange={(e) => setObservacao(e.target.value)}
          rows={3}
          maxLength={500}
          className="mt-1 block w-full rounded-md border border-line bg-surface px-3 py-2 text-sm"
        />
        {erro && (
          <p role="alert" className="mt-3 rounded-md border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
            {erro}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={fechar}
            disabled={pendente}
            className="rounded-md border border-line px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-bg disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={confirmar}
            disabled={pendente}
            className={`rounded-md px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${
              aprovando ? "bg-navy hover:bg-navy/90" : "bg-danger hover:bg-danger/90"
            }`}
          >
            {pendente ? "Aguarde..." : aprovando ? "Aprovar" : "Recusar"}
          </button>
        </div>
      </dialog>
    </>
  );
}
