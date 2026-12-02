import type { AnoResidencia } from "@/lib/escala/regras/tipos";

/** Cor de cada ano da residência (contraste de texto 4,5:1 em todos). Externo: contorno tracejado. */
export const COR_ANO: Record<AnoResidencia, string> = {
  R1: "bg-active text-petrol-text ring-1 ring-inset ring-petrol/30",
  R2: "bg-petrol text-white",
  R3: "bg-navy text-white",
  E: "border border-dashed border-navy/60 bg-surface text-navy",
};

/** Etiqueta pequena com o ano (R1, R2, R3 ou E, de Externo). */
export function EtiquetaAno({ ano, className = "" }: { ano: AnoResidencia; className?: string }) {
  return (
    <span
      title={ano === "E" ? "Externo (de outro programa)" : undefined}
      className={`inline-grid h-4 min-w-[1.6rem] shrink-0 place-items-center rounded px-1 text-[10px] font-bold leading-none ${COR_ANO[ano]} ${className}`}
    >
      {ano === "E" ? (
        <>
          <span aria-hidden="true">E</span>
          <span className="sr-only">Externo</span>
        </>
      ) : (
        ano
      )}
    </span>
  );
}

/** Legenda dos anos, para quadros e tabelas. */
export function LegendaAnos() {
  return (
    <span className="inline-flex items-center gap-2 text-xs text-ink-secondary">
      <EtiquetaAno ano="R1" />
      <EtiquetaAno ano="R2" />
      <EtiquetaAno ano="R3" />
      <EtiquetaAno ano="E" />
    </span>
  );
}
