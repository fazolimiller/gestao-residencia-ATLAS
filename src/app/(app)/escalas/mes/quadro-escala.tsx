"use client";

import { useRef, type ReactNode } from "react";

/**
 * Moldura da tabela da Escala do mês no computador: rola para os lados e para baixo (cabeçalho e
 * coluna "Dia" presos) e, ao passar o mouse ou o foco num residente, realça todas as aparições dele no mês.
 */
export function QuadroEscala({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const atual = useRef<string | null>(null);

  function realcar(alvo: EventTarget | null) {
    const id = (alvo as HTMLElement | null)?.closest?.<HTMLElement>("[data-residente]")?.dataset.residente ?? null;
    if (id === atual.current) return;
    const raiz = ref.current;
    if (!raiz) return;
    raiz.querySelectorAll("[data-realce]").forEach((el) => el.removeAttribute("data-realce"));
    if (id) raiz.querySelectorAll(`[data-residente="${CSS.escape(id)}"]`).forEach((el) => el.setAttribute("data-realce", ""));
    atual.current = id;
  }

  return (
    <div
      ref={ref}
      onMouseOver={(e) => realcar(e.target)}
      onMouseLeave={() => realcar(null)}
      onFocus={(e) => realcar(e.target)}
      onBlur={() => realcar(null)}
      className="relative hidden max-h-[calc(100dvh-9rem)] overflow-auto rounded-2xl border border-line bg-surface shadow-card [scrollbar-color:var(--atlas-text-muted)_var(--atlas-bg)] [scrollbar-width:auto] md:block"
    >
      {children}
    </div>
  );
}
