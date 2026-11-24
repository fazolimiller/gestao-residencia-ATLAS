import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { mesVizinho } from "@/lib/escala/servico";

import { nomeDoMes } from "@/lib/escala/descricao";

/** Navegação entre meses. `montarHref` recebe "aaaa-mm" e devolve o link preservando os filtros. */
export function NavegadorMes({
  mes,
  montarHref,
  acao,
}: {
  mes: string;
  montarHref: (mes: string) => string;
  /** Botão ou link à direita da navegação (ex.: exportar PDF). */
  acao?: React.ReactNode;
}) {
  return (
    <nav aria-label="Escolher o mês" className="mb-4 flex flex-wrap items-center gap-2">
      <Link
        href={montarHref(mesVizinho(mes, -1))}
        aria-label="Mês anterior"
        className="rounded-lg border border-line bg-surface p-2 text-navy hover:bg-bg"
      >
        <ChevronLeft size={18} aria-hidden="true" />
      </Link>
      <h2 className="min-w-44 text-center text-base font-semibold text-navy first-letter:uppercase">{nomeDoMes(mes)}</h2>
      <Link
        href={montarHref(mesVizinho(mes, 1))}
        aria-label="Próximo mês"
        className="rounded-lg border border-line bg-surface p-2 text-navy hover:bg-bg"
      >
        <ChevronRight size={18} aria-hidden="true" />
      </Link>
      {acao && <div className="ml-auto">{acao}</div>}
    </nav>
  );
}
