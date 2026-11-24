"use client";

import { useState, useTransition } from "react";
import { alternarAtivo, redefinirSenha, type EstadoUsuario } from "@/server/usuarios-acoes";

export function AcoesUsuario({
  usuarioId,
  ativo,
  ehVoce,
}: {
  usuarioId: string;
  ativo: boolean;
  ehVoce: boolean;
}) {
  const [resultado, setResultado] = useState<EstadoUsuario | null>(null);
  const [pendente, iniciar] = useTransition();

  function executar(acao: (id: string) => Promise<EstadoUsuario>, confirmacao: string) {
    if (!window.confirm(confirmacao)) return;
    iniciar(async () => setResultado(await acao(usuarioId)));
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pendente}
          onClick={() =>
            executar(redefinirSenha, "Redefinir a senha? A pessoa será desconectada e precisará trocar a senha no próximo acesso.")
          }
          className="rounded-md border border-navy px-3 py-1.5 text-xs font-medium text-navy hover:bg-bg disabled:opacity-60"
        >
          Redefinir senha
        </button>
        {!ehVoce && (
          <button
            type="button"
            disabled={pendente}
            onClick={() =>
              executar(
                alternarAtivo,
                ativo ? "Desativar esta conta? A pessoa perde o acesso imediatamente." : "Reativar esta conta?",
              )
            }
            className="rounded-md border border-line px-3 py-1.5 text-xs font-medium text-ink-secondary hover:bg-bg disabled:opacity-60"
          >
            {ativo ? "Desativar" : "Reativar"}
          </button>
        )}
      </div>
      <div aria-live="polite">
        {resultado?.erro && <p className="text-xs text-danger">{resultado.erro}</p>}
        {resultado?.ok && <p className="text-xs text-success">{resultado.ok}</p>}
        {resultado?.senhaTemporaria && (
          <p className="mt-1 rounded-md bg-active px-2 py-1 font-mono text-sm text-navy">
            {resultado.senhaTemporaria}
          </p>
        )}
      </div>
    </div>
  );
}
