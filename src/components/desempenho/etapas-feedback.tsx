import { Check, ChevronRight } from "lucide-react";
import type { EtapaFeedback } from "@/lib/desempenho/julgamento";

const BOLA = {
  feita: "bg-success/10 text-success",
  atual: "bg-warning/10 text-warning ring-1 ring-inset ring-warning/40",
  futura: "bg-bg text-ink-muted ring-1 ring-inset ring-line",
} as const;

/** As quatro etapas do Feedback (respostas, julgamento, finalizar, resultado) e em que ponto cada uma está. */
export function EtapasFeedback({ etapas }: { etapas: EtapaFeedback[] }) {
  return (
    <ol aria-label="Etapas do Feedback" className="flex flex-col gap-3 sm:flex-row sm:items-center">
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

/** Os números do julgamento: aguardando, aprovadas, invalidadas e residentes com pendência. */
export function NumerosJulgamento({
  aguardando,
  aprovadas,
  invalidadas,
  residentesPendentes,
}: {
  aguardando: number;
  aprovadas: number;
  invalidadas: number;
  residentesPendentes: number;
}) {
  const itens = [
    { valor: aguardando, rotulo: aguardando === 1 ? "aguarda julgamento" : "aguardam julgamento", cor: aguardando ? "text-warning" : "text-navy" },
    { valor: aprovadas, rotulo: aprovadas === 1 ? "aprovada" : "aprovadas", cor: "text-success" },
    { valor: invalidadas, rotulo: invalidadas === 1 ? "invalidada" : "invalidadas", cor: invalidadas ? "text-danger" : "text-navy" },
    {
      valor: residentesPendentes,
      rotulo: residentesPendentes === 1 ? "residente com pendência" : "residentes com pendência",
      cor: "text-navy",
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {itens.map((n) => (
        <div key={n.rotulo} className="flex flex-col-reverse rounded-xl bg-bg px-4 py-3">
          <dt className="text-xs text-ink-secondary">{n.rotulo}</dt>
          <dd className={`text-2xl font-semibold tabular-nums ${n.cor}`}>{n.valor}</dd>
        </div>
      ))}
    </dl>
  );
}
