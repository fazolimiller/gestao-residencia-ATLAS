import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { mesVizinho } from "@/lib/escala/servico";

import { nomeDoMes } from "@/lib/escala/descricao";

/** Navegação entre meses. `montarHref` recebe "aaaa-mm" e devolve o link preservando os filtros. */
export function NavegadorMes({ mes, montarHref }: { mes: string; montarHref: (mes: string) => string }) {
  return (
    <nav aria-label="Escolher o mês" className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
      <Link
        href={montarHref(mesVizinho(mes, -1))}
        aria-label="Mês anterior"
        className="rounded-lg p-1.5 text-ink-secondary hover:bg-bg hover:text-navy"
      >
        <ChevronLeft size={18} aria-hidden="true" />
      </Link>
      <h2 className="min-w-40 text-center text-sm font-semibold text-navy first-letter:uppercase">{nomeDoMes(mes)}</h2>
      <Link
        href={montarHref(mesVizinho(mes, 1))}
        aria-label="Próximo mês"
        className="rounded-lg p-1.5 text-ink-secondary hover:bg-bg hover:text-navy"
      >
        <ChevronRight size={18} aria-hidden="true" />
      </Link>
    </nav>
  );
}
