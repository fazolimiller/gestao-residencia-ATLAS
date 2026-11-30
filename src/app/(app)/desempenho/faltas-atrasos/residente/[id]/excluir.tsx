"use client";

import { useState, useTransition } from "react";
import { excluirFaltaOuAtraso } from "@/server/faltas-acoes";
import { LIMITES_REGISTRO } from "@/lib/desempenho/faltas";
import { Janela } from "@/components/ui/janela";

/** A coordenação exclui um registro aceito; o motivo é obrigatório e vai para a auditoria. */
export function ExcluirRegistro({ id, descricao }: { id: string; descricao: string }) {
  const [aberta, setAberta] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | undefined>();
  const [pendente, iniciar] = useTransition();

  function fechar() {
    setAberta(false);
    setMotivo("");
    setErro(undefined);
  }

  function confirmar() {
    iniciar(async () => {
      const r = await excluirFaltaOuAtraso({ id, motivo });
      if (r.erro) setErro(r.erro);
      else fechar();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAberta(true)}
        className="rounded-lg border border-danger/30 px-3 py-1.5 text-xs font-medium text-danger hover:bg-danger/5"
      >
        Excluir
      </button>
      <Janela aberta={aberta} aoFechar={fechar} titulo="Excluir registro">
        <p className="text-sm text-ink-secondary">
          {descricao} sai do quadro e da lista. Não é possível desfazer; a auditoria guarda o resumo e o motivo.
        </p>
        <label htmlFor={`motivo-excluir-${id}`} className="mt-4 block text-sm font-medium text-navy">
          Motivo da exclusão (obrigatório)
        </label>
        <textarea
          id={`motivo-excluir-${id}`}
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
            onClick={fechar}
            disabled={pendente}
            className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-bg disabled:opacity-60"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={confirmar}
            disabled={pendente}
            className="rounded-lg bg-danger px-4 py-2 text-sm font-semibold text-white hover:bg-danger/90 disabled:opacity-60"
          >
            {pendente ? "Aguarde..." : "Excluir"}
          </button>
        </div>
      </Janela>
    </>
  );
}
