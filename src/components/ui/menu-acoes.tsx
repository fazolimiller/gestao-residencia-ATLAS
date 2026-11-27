"use client";

import { MoreHorizontal } from "lucide-react";

/**
 * Menu suspenso de ações (o "⋯"), feito com <details>: abre e fecha sem JavaScript próprio e funciona
 * pelo teclado. `rotulo` é o nome do botão para leitores de tela (ex.: "Mais ações: Ana Ribeiro");
 * `gatilho` troca o ícone ⋯ por outro conteúdo (ex.: "⋯ Pasta").
 * Os itens podem ser ItemMenu ou BotaoAcao com variante "menu" (que abre a confirmação).
 */
export function MenuAcoes({
  rotulo,
  gatilho,
  children,
}: {
  rotulo: string;
  gatilho?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <details className="relative [&[open]>summary]:bg-bg">
      <summary
        aria-label={gatilho ? undefined : rotulo}
        className={`cursor-pointer list-none text-ink-muted hover:bg-bg [&::-webkit-details-marker]:hidden ${
          gatilho
            ? "inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-[13px] font-medium text-navy hover:border-ink-muted/40"
            : "grid h-8 w-8 place-items-center rounded-lg"
        }`}
      >
        {gatilho ?? <MoreHorizontal size={18} aria-hidden="true" />}
      </summary>
      <div className="absolute right-0 top-[calc(100%+4px)] z-20 flex min-w-48 flex-col items-stretch rounded-xl border border-line bg-surface p-1.5 text-left shadow-flutuante">
        {children}
      </div>
    </details>
  );
}

/** Item simples do menu: executa e fecha o menu. */
export function ItemMenu({
  aoEscolher,
  perigo = false,
  disabled = false,
  children,
}: {
  aoEscolher: () => void;
  perigo?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={(e) => {
        const menu = e.currentTarget.closest("details");
        if (menu) menu.open = false;
        aoEscolher();
      }}
      className={`rounded-lg px-2.5 py-2 text-left text-[13px] disabled:opacity-60 ${perigo ? "text-danger hover:bg-danger/5" : "text-ink hover:bg-bg"}`}
    >
      {children}
    </button>
  );
}
