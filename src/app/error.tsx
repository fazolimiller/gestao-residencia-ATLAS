"use client";

import { useEffect } from "react";

/** Tela de erro: mensagem amigável, sem detalhes técnicos ou dados pessoais. */
export default function Erro({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Só o código do erro vai ao console; nada de dados do usuário.
    console.error("Erro na aplicação", error.digest);
  }, [error]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <h1 className="text-2xl font-semibold text-navy">Algo deu errado</h1>
      <p className="mt-2 max-w-md text-sm text-ink-secondary">
        Não foi possível concluir a ação. Tente de novo; se o problema continuar, avise a coordenação
        {error.digest ? ` informando o código ${error.digest}` : ""}.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-lg bg-navy px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy/90"
        >
          Tentar de novo
        </button>
        <a
          href="/login"
          className="rounded-lg border border-navy px-5 py-2.5 text-sm font-medium text-navy hover:bg-surface"
        >
          Ir para o login
        </a>
      </div>
    </main>
  );
}
