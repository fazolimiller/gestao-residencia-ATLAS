"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

/**
 * Janela modal acessível (usa <dialog>): `lateral` encosta à direita, ocupando a altura da tela;
 * sem `lateral`, fica centralizada. Fecha com Esc, no X ou clicando fora.
 */
export function Janela({
  aberta,
  aoFechar,
  titulo,
  lateral = false,
  children,
}: {
  aberta: boolean;
  aoFechar: () => void;
  titulo: string;
  lateral?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = `janela-${titulo.normalize("NFD").replace(/[^\w]+/g, "-").toLowerCase()}`;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberta && !d.open) d.showModal();
    if (!aberta && d.open) d.close();
  }, [aberta]);

  return (
    <dialog
      ref={ref}
      onClose={aoFechar}
      onClick={(e) => {
        if (e.target === ref.current) aoFechar();
      }}
      aria-labelledby={id}
      className={`whitespace-normal bg-surface p-0 text-left text-ink shadow-flutuante backdrop:bg-navy/35 ${
        lateral ? "ml-auto mr-0 mt-0 h-dvh max-h-dvh w-[min(28rem,100vw)] max-w-none" : "m-auto w-[min(30rem,calc(100vw-2rem))] rounded-2xl"
      }`}
    >
      {aberta && (
        <div className={`flex flex-col ${lateral ? "h-full" : ""}`}>
          <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
            <h2 id={id} className="text-lg font-semibold tracking-tight text-navy">
              {titulo}
            </h2>
            <button type="button" onClick={aoFechar} aria-label="Fechar" className="rounded-lg p-1.5 text-ink-muted hover:bg-bg">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <div className={`px-6 py-5 ${lateral ? "flex-1 overflow-y-auto" : ""}`}>{children}</div>
        </div>
      )}
    </dialog>
  );
}
