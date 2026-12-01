"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export type DiaFaixa = {
  /** aaaa-mm-dd */
  dia: string;
  /** "qua", "sáb"... */
  semana: string;
  /** Título do painel, ex.: "Quarta, 02/12". */
  titulo: string;
  feriado?: string;
  hoje: boolean;
  /** Domingo e dias sem escala ficam apagados na faixa. */
  apagado: boolean;
  /** Ponto sob o número: falta gente (laranja), tem escala (petróleo) ou nada. */
  estado: "falta" | "tem" | "vazio";
};

/**
 * Escala do mês no celular: faixa com os dias do mês no topo (rola para o lado) e, embaixo, só o
 * dia escolhido. Os painéis de todos os dias já vêm prontos do servidor; aqui só se escolhe qual mostrar.
 */
export function EscalaCelular({ dias, inicial, paineis }: { dias: DiaFaixa[]; inicial: string; paineis: Record<string, ReactNode> }) {
  const [escolhido, setEscolhido] = useState(inicial);
  const faixaRef = useRef<HTMLDivElement>(null);

  // Centraliza o dia escolhido na faixa ao abrir a página e ao trocar de dia.
  useEffect(() => {
    const botao = faixaRef.current?.querySelector<HTMLElement>(`[data-dia="${escolhido}"]`);
    const faixa = faixaRef.current;
    if (botao && faixa) faixa.scrollTo({ left: botao.offsetLeft - faixa.clientWidth / 2 + botao.clientWidth / 2, behavior: "smooth" });
  }, [escolhido]);

  if (dias.length === 0) {
    return <p className="rounded-2xl border border-line bg-surface px-4 py-6 text-center text-sm text-ink-muted">Nenhum dia encontrado.</p>;
  }
  const atual = dias.find((d) => d.dia === escolhido) ?? dias[0];

  return (
    <div>
      <div ref={faixaRef} role="group" aria-label="Escolher o dia" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
        {dias.map((d) => {
          const ativo = d.dia === atual.dia;
          return (
            <button
              key={d.dia}
              type="button"
              data-dia={d.dia}
              aria-pressed={ativo}
              aria-label={`${d.titulo}${d.feriado ? `, ${d.feriado}` : ""}${d.estado === "falta" ? ", falta residente" : ""}`}
              onClick={() => setEscolhido(d.dia)}
              className={`flex w-12 shrink-0 flex-col items-center rounded-xl border py-1.5 ${
                ativo
                  ? "border-navy bg-navy text-white"
                  : `border-line bg-surface ${d.hoje ? "shadow-[inset_0_-3px_0_var(--atlas-petrol)]" : ""} ${d.apagado ? "opacity-50" : ""}`
              }`}
            >
              <span className={`text-[10px] font-semibold uppercase ${ativo ? "text-white/80" : d.feriado ? "text-danger" : "text-ink-muted"}`}>
                {d.semana}
              </span>
              <span className="text-base font-bold tabular-nums leading-tight">{d.dia.slice(8)}</span>
              <span
                aria-hidden="true"
                className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                  d.estado === "falta" ? "bg-warning" : d.estado === "tem" ? (ativo ? "bg-white" : "bg-petrol") : "bg-transparent"
                }`}
              />
            </button>
          );
        })}
      </div>
      <p className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ink-muted" aria-hidden="true">
        <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-petrol" />com escala</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-warning" />falta residente</span>
      </p>

      <section aria-live="polite" aria-label={atual.titulo}>
        <h2 className="mb-2 flex flex-wrap items-center gap-2 px-0.5 text-[13px] font-semibold uppercase tracking-wider text-ink-secondary">
          {atual.titulo}
          {atual.hoje && <span className="rounded bg-petrol px-1.5 text-[10px] font-bold normal-case tracking-normal text-white">Hoje</span>}
          {atual.feriado && <span className="text-[12px] normal-case tracking-normal text-danger">{atual.feriado}</span>}
        </h2>
        {dias.map((d) => (
          <div key={d.dia} className={d.dia === atual.dia ? "flex flex-col gap-2" : "hidden"}>
            {paineis[d.dia]}
          </div>
        ))}
      </section>
    </div>
  );
}
