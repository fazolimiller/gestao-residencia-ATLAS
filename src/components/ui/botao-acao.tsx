"use client";

import { useState, useTransition } from "react";
import { DialogoConfirmacao } from "./dialogo-confirmacao";

type Resultado = { erro?: string; ok?: string };

/**
 * Botão que dispara uma ação do servidor (já com os argumentos ligados por `bind`).
 * Com `confirmacao`, abre antes uma janela de confirmação. Mostra erro (e, se pedido, sucesso).
 */
export function BotaoAcao({
  acao,
  rotulo,
  confirmacao,
  tituloConfirmacao,
  perigo = false,
  variante = "secundario",
  mostrarSucesso = false,
}: {
  acao: () => Promise<Resultado>;
  rotulo: string;
  confirmacao?: string;
  tituloConfirmacao?: string;
  perigo?: boolean;
  variante?: "primario" | "secundario" | "discreto";
  mostrarSucesso?: boolean;
}) {
  const [pendente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [confirmando, setConfirmando] = useState(false);

  const classes = {
    primario: "bg-navy text-white hover:bg-navy/90 border border-navy",
    secundario: "border border-navy text-navy hover:bg-bg",
    discreto: perigo
      ? "border border-danger/30 text-danger hover:bg-danger/5"
      : "border border-line text-ink-secondary hover:bg-bg",
  }[variante];

  function executar() {
    iniciar(async () => {
      const r = await acao();
      setResultado(r);
      if (!r.erro) setConfirmando(false);
    });
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={pendente}
        onClick={() => (confirmacao ? setConfirmando(true) : executar())}
        className={`rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-60 ${classes}`}
      >
        {pendente && !confirmando ? "Aguarde..." : rotulo}
      </button>
      <span aria-live="polite">
        {!confirmando && resultado?.erro && <span className="text-xs text-danger">{resultado.erro}</span>}
        {mostrarSucesso && resultado?.ok && <span className="text-xs text-success">{resultado.ok}</span>}
      </span>
      {confirmacao && (
        <DialogoConfirmacao
          aberto={confirmando}
          titulo={tituloConfirmacao ?? rotulo}
          mensagem={confirmacao}
          confirmarRotulo={rotulo}
          perigo={perigo}
          pendente={pendente}
          erro={confirmando ? resultado?.erro : undefined}
          aoConfirmar={executar}
          aoCancelar={() => {
            setConfirmando(false);
            setResultado(null);
          }}
        />
      )}
    </span>
  );
}
