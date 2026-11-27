import { ChevronDown, CircleCheck, TriangleAlert } from "lucide-react";
import { descreverAlerta, ROTULO_ALERTA } from "@/lib/escala/descricao";
import type { Alerta, CodigoAlerta } from "@/lib/escala/regras";

/**
 * Alertas de conflito: avisam, mas não bloqueiam. Visíveis só para a coordenação.
 * Mostra um resumo por tipo numa linha; a lista completa abre ao clicar.
 */
export function ListaAlertas({
  alertas,
  residentes,
  locais,
  extra,
}: {
  alertas: Alerta[];
  residentes: Map<string, string>;
  locais: Map<string, string>;
  /** Conteúdo à direita da linha de resumo (por exemplo, uma legenda). */
  extra?: React.ReactNode;
}) {
  if (alertas.length === 0) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm text-ink-secondary">
        <span className="inline-flex items-center gap-2">
          <CircleCheck size={16} className="text-success" aria-hidden="true" />
          Nenhum alerta de conflito neste período.
        </span>
        {extra && <span className="ml-auto">{extra}</span>}
      </div>
    );
  }
  const ordenados = [...alertas].sort((a, b) => (a.data ?? "").localeCompare(b.data ?? ""));
  const porCodigo = new Map<CodigoAlerta, number>();
  for (const a of alertas) porCodigo.set(a.codigo, (porCodigo.get(a.codigo) ?? 0) + 1);

  return (
    <details aria-label="Alertas de conflito" className="group rounded-xl border border-line bg-surface">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="mr-1 inline-flex items-center gap-2 text-sm font-semibold text-warning">
          <TriangleAlert size={16} aria-hidden="true" />
          {alertas.length} alerta{alertas.length > 1 ? "s" : ""}
        </span>
        {[...porCodigo].map(([codigo, n]) => (
          <span key={codigo} className="rounded-full bg-warning/10 px-2.5 py-1 text-xs font-medium text-warning">
            <b className="font-bold">{n}</b> · {ROTULO_ALERTA[codigo]}
          </span>
        ))}
        <span className="inline-flex items-center gap-1 text-xs font-medium text-petrol-text">
          <span className="group-open:hidden">Ver todos</span>
          <span className="hidden group-open:inline">Recolher</span>
          <ChevronDown size={14} className="transition-transform group-open:rotate-180" aria-hidden="true" />
        </span>
        {extra && <span className="ml-auto">{extra}</span>}
      </summary>
      <ul className="flex max-h-72 flex-col gap-1.5 overflow-y-auto border-t border-line px-4 py-3 text-sm text-ink">
        {ordenados.map((a, i) => (
          <li key={`${a.codigo}-${a.referencias.join("-")}-${i}`}>
            <span className="font-medium">{ROTULO_ALERTA[a.codigo]}.</span>{" "}
            {descreverAlerta(a, { residentes, locais })}
          </li>
        ))}
      </ul>
    </details>
  );
}
