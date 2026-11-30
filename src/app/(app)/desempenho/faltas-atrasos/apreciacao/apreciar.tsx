"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, Pencil, X } from "lucide-react";
import { apreciarFaltaOuAtraso, type Decisao } from "@/server/faltas-acoes";
import { LIMITES_REGISTRO, type TipoRegistro } from "@/lib/desempenho/faltas";
import { Janela } from "@/components/ui/janela";

/**
 * Apreciação de um registro pendente: aceitar como injustificado (conta no quadro), aceitar como
 * justificado (fica só como registro) ou recusar, com motivo que o preceptor verá.
 */
export function Apreciar({ id, tipo, nome, editarHref }: { id: string; tipo: TipoRegistro; nome: string; editarHref: string }) {
  const [recusando, setRecusando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | undefined>();
  const [pendente, iniciar] = useTransition();
  const fem = tipo === "ABSENCE";

  function decidir(decisao: Decisao) {
    setErro(undefined);
    iniciar(async () => {
      const r = await apreciarFaltaOuAtraso({ id, decisao, motivo: decisao === "RECUSAR" ? motivo : undefined });
      if (r.erro) setErro(r.erro);
      else setRecusando(false);
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pendente}
          onClick={() => decidir("INJUSTIFICADA")}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-navy px-3.5 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-60"
        >
          <Check size={16} aria-hidden="true" />
          Aceitar como {fem ? "injustificada" : "injustificado"}
        </button>
        <button
          type="button"
          disabled={pendente}
          onClick={() => decidir("JUSTIFICADA")}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-navy px-3.5 text-sm font-medium text-navy hover:bg-bg disabled:opacity-60"
        >
          <Check size={16} aria-hidden="true" />
          Aceitar como {fem ? "justificada" : "justificado"}
        </button>
        <Link
          href={editarHref}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line px-3.5 text-sm font-medium text-ink-secondary hover:bg-bg"
        >
          <Pencil size={15} aria-hidden="true" />
          Editar
        </Link>
        <button
          type="button"
          disabled={pendente}
          onClick={() => setRecusando(true)}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-danger/40 px-3.5 text-sm font-medium text-danger hover:bg-danger/5 disabled:opacity-60 sm:ml-auto"
        >
          <X size={16} aria-hidden="true" />
          Recusar
        </button>
      </div>
      <div aria-live="polite">
        {!recusando && erro && (
          <p role="alert" className="text-sm text-danger">
            {erro}
          </p>
        )}
      </div>

      <Janela aberta={recusando} aoFechar={() => (setRecusando(false), setErro(undefined))} titulo="Recusar registro">
        <p className="text-sm text-ink-secondary">
          O registro de {fem ? "falta" : "atraso"} de {nome} não entra no quadro. Quem registrou verá o motivo.
        </p>
        <label htmlFor={`motivo-${id}`} className="mt-4 block text-sm font-medium text-navy">
          Motivo da recusa (obrigatório)
        </label>
        <textarea
          id={`motivo-${id}`}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          rows={3}
          maxLength={LIMITES_REGISTRO.motivo.max}
          className="mt-1 block w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm"
        />
        {erro && (
          <p role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
            {erro}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setRecusando(false)}
            disabled={pendente}
            className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-bg disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => decidir("RECUSAR")}
            disabled={pendente}
            className="rounded-lg bg-danger px-4 py-2 text-sm font-semibold text-white hover:bg-danger/90 disabled:opacity-60"
          >
            {pendente ? "Aguarde..." : "Recusar"}
          </button>
        </div>
      </Janela>
    </div>
  );
}
