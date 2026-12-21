import Link from "next/link";
import { Check, ChevronRight } from "lucide-react";
import type { EtapaFeedback } from "@/lib/desempenho/julgamento";

const BOLA = {
  feita: "bg-success/10 text-success",
  atual: "bg-warning/10 text-warning ring-1 ring-inset ring-warning/40",
  futura: "bg-bg text-ink-muted ring-1 ring-inset ring-line",
} as const;

/** As quatro etapas do Feedback ou da Avaliação e em que ponto cada uma está. */
export function EtapasFeedback({ etapas, rotulo = "Etapas do Feedback" }: { etapas: EtapaFeedback[]; rotulo?: string }) {
  return (
    <ol aria-label={rotulo} className="flex flex-col gap-3 sm:flex-row sm:items-center">
      {etapas.map((e, i) => (
        <li key={e.titulo} className="flex flex-1 items-center gap-2.5">
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${BOLA[e.estado]}`}
            aria-hidden="true"
          >
            {e.estado === "feita" ? <Check size={14} /> : i + 1}
          </span>
          <span className="min-w-0 text-xs leading-snug">
            <span className={`block text-sm font-semibold ${e.estado === "futura" ? "text-ink-secondary" : "text-navy"}`}>
              {i + 1}. {e.titulo}
              <span className="sr-only">{e.estado === "feita" ? " (concluída)" : e.estado === "atual" ? " (em andamento)" : " (a fazer)"}</span>
            </span>
            <span className="text-ink-secondary">{e.detalhe}</span>
          </span>
          {i < etapas.length - 1 && <ChevronRight size={16} className="ml-auto hidden shrink-0 text-ink-muted sm:block" aria-hidden="true" />}
        </li>
      ))}
    </ol>
  );
}

/**
 * Os números do julgamento: aguardando, aprovadas e invalidadas (cada um abre a lista filtrada) e um
 * último número de contexto (residentes ou avaliadores com pendência).
 */
export function NumerosJulgamento({
  aguardando,
  aprovadas,
  invalidadas,
  extra,
  href,
}: {
  aguardando: number;
  aprovadas: number;
  invalidadas: number;
  extra: { valor: number; rotulo: string };
  /** Endereço da lista filtrada por situação. */
  href: (situacao: "PENDING" | "APPROVED" | "INVALIDATED") => string;
}) {
  const itens = [
    { sit: "PENDING" as const, valor: aguardando, rotulo: aguardando === 1 ? "aguarda julgamento" : "aguardam julgamento", cor: aguardando ? "text-warning" : "text-navy" },
    { sit: "APPROVED" as const, valor: aprovadas, rotulo: aprovadas === 1 ? "aprovada" : "aprovadas", cor: "text-success" },
    { sit: "INVALIDATED" as const, valor: invalidadas, rotulo: invalidadas === 1 ? "invalidada" : "invalidadas", cor: invalidadas ? "text-danger" : "text-navy" },
  ];
  return (
    <ul aria-label="Números do julgamento" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {itens.map((n) => (
        <li key={n.sit}>
          <Link
            href={href(n.sit)}
            scroll={false}
            title="Ver na lista"
            className="flex h-full flex-col rounded-xl bg-bg px-4 py-3 ring-1 ring-inset ring-transparent transition-colors hover:ring-navy/30"
          >
            <span className={`text-2xl font-semibold tabular-nums ${n.cor}`}>{n.valor}</span>
            <span className="text-xs text-ink-secondary">{n.rotulo}</span>
          </Link>
        </li>
      ))}
      <li className="flex flex-col rounded-xl bg-bg px-4 py-3">
        <span className="text-2xl font-semibold tabular-nums text-navy">{extra.valor}</span>
        <span className="text-xs text-ink-secondary">{extra.rotulo}</span>
      </li>
    </ul>
  );
}
