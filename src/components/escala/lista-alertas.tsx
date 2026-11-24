import { TriangleAlert } from "lucide-react";
import { descreverAlerta, ROTULO_ALERTA } from "@/lib/escala/descricao";
import type { Alerta } from "@/lib/escala/regras";

/** Alertas de conflito: avisam, mas não bloqueiam. Visíveis só para a coordenação. */
export function ListaAlertas({
  alertas,
  residentes,
  locais,
}: {
  alertas: Alerta[];
  residentes: Map<string, string>;
  locais: Map<string, string>;
}) {
  if (alertas.length === 0) {
    return (
      <p className="rounded-lg border border-line bg-surface px-4 py-3 text-sm text-ink-secondary">
        Nenhum alerta de conflito neste período.
      </p>
    );
  }
  const ordenados = [...alertas].sort((a, b) => (a.data ?? "").localeCompare(b.data ?? ""));
  return (
    <section aria-label="Alertas de conflito" className="rounded-lg border border-warning/40 bg-warning/5 px-4 py-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-warning">
        <TriangleAlert size={16} aria-hidden="true" />
        {alertas.length} alerta{alertas.length > 1 ? "s" : ""} de conflito (não bloqueiam)
      </h3>
      <ul className="mt-2 flex max-h-64 flex-col gap-1.5 overflow-y-auto text-sm text-ink">
        {ordenados.map((a, i) => (
          <li key={`${a.codigo}-${a.referencias.join("-")}-${i}`}>
            <span className="font-medium">{ROTULO_ALERTA[a.codigo]}.</span>{" "}
            {descreverAlerta(a, { residentes, locais })}
          </li>
        ))}
      </ul>
    </section>
  );
}
