"use client";

import { useState, useTransition } from "react";

type Resultado = { erro?: string; ok?: string };

/**
 * Botão que dispara uma ação do servidor (já com os argumentos ligados por `bind`),
 * com confirmação opcional e mensagem de erro ou sucesso ao lado.
 */
export function BotaoAcao({
  acao,
  rotulo,
  confirmacao,
  variante = "secundario",
  mostrarSucesso = false,
}: {
  acao: () => Promise<Resultado>;
  rotulo: string;
  confirmacao?: string;
  variante?: "primario" | "secundario" | "discreto";
  mostrarSucesso?: boolean;
}) {
  const [pendente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<Resultado | null>(null);

  const classes = {
    primario: "bg-navy text-white hover:bg-navy/90 border border-navy",
    secundario: "border border-navy text-navy hover:bg-bg",
    discreto: "border border-line text-ink-secondary hover:bg-bg",
  }[variante];

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={pendente}
        onClick={() => {
          if (confirmacao && !window.confirm(confirmacao)) return;
          iniciar(async () => setResultado(await acao()));
        }}
        className={`rounded-md px-3 py-1.5 text-xs font-medium disabled:opacity-60 ${classes}`}
      >
        {pendente ? "Aguarde..." : rotulo}
      </button>
      <span aria-live="polite">
        {resultado?.erro && <span className="text-xs text-danger">{resultado.erro}</span>}
        {mostrarSucesso && resultado?.ok && <span className="text-xs text-success">{resultado.ok}</span>}
      </span>
    </span>
  );
}
