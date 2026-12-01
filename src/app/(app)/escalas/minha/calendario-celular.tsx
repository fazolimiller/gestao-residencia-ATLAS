"use client";

import { useState } from "react";
import { SEMANA_CURTA, ddmm } from "@/lib/datas";
import type { DiaMinha } from "@/lib/escala/minha";
import { COR_EVENTO, COR_PERIODO, COR_PONTO } from "./cores";

const SEMANA_LONGA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const ROTULO_TIPO = { INTERNAL: "interno", EXTERNAL: "externo", FERIAS: "férias" } as const;

/** Dia da semana (0 = domingo) de uma data aaaa-mm-dd. */
function semanaDe(dia: string) {
  return new Date(`${dia}T12:00:00Z`).getUTCDay();
}

/**
 * Minha escala no celular: o mês em calendário compacto (um ponto por compromisso, faixa colorida do
 * estágio no alto de cada dia) e, embaixo, o detalhe do dia tocado. Abre no dia de hoje.
 */
export function CalendarioCelular({ semanas, hoje }: { semanas: DiaMinha[][]; hoje: string }) {
  const doMes = semanas.flat().filter((d) => !d.foraDoMes);
  const [escolhido, setEscolhido] = useState(doMes.some((d) => d.dia === hoje) ? hoje : (doMes[0]?.dia ?? ""));
  const dia = doMes.find((d) => d.dia === escolhido) ?? doMes[0];

  return (
    <div className="md:hidden">
      <div className="grid grid-cols-7 gap-1 p-2" role="group" aria-label="Escolher o dia">
        {SEMANA_CURTA.map((s) => (
          <span key={s} aria-hidden="true" className="pb-0.5 text-center text-[10px] font-semibold uppercase text-ink-muted">
            {s}
          </span>
        ))}
        {semanas.flat().map((d) => {
          if (d.foraDoMes) {
            return (
              <span key={d.dia} aria-hidden="true" className="grid aspect-square place-items-center rounded-lg text-[13px] font-semibold tabular-nums text-ink-muted/40">
                {Number(d.dia.slice(8))}
              </span>
            );
          }
          const ativo = d.dia === dia?.dia;
          return (
            <button
              key={d.dia}
              type="button"
              aria-pressed={ativo}
              aria-label={`${SEMANA_LONGA[semanaDe(d.dia)]}, ${ddmm(d.dia)}${d.feriado ? `, ${d.feriado}` : ""}${
                d.eventos.length ? `: ${d.eventos.map((e) => `${e.rotulo}${e.detalhe ? ` ${e.detalhe}` : ""}`).join(", ")}` : ""
              }`}
              onClick={() => setEscolhido(d.dia)}
              className={`relative flex aspect-square flex-col items-center justify-center gap-1 overflow-hidden rounded-lg border text-[13px] font-semibold tabular-nums ${
                ativo
                  ? "border-navy bg-navy text-white"
                  : `${d.naoUtil ? "bg-bg" : "bg-surface"} ${d.hoje ? "border-petrol text-petrol-text" : "border-line text-navy"}`
              }`}
            >
              {d.periodo && <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 ${COR_PERIODO[d.periodo.tipo]}`} />}
              <span className={d.feriado && !ativo ? "text-danger" : ""}>{Number(d.dia.slice(8))}</span>
              <span aria-hidden="true" className="flex h-1.5 gap-0.5">
                {d.eventos.slice(0, 3).map((e, i) => (
                  <span key={i} className={`h-1.5 w-1.5 rounded-full ${ativo ? "bg-white" : COR_PONTO[e.tipo]}`} />
                ))}
              </span>
            </button>
          );
        })}
      </div>

      {dia && (
        <section aria-live="polite" aria-label={`${SEMANA_LONGA[semanaDe(dia.dia)]}, ${ddmm(dia.dia)}`} className="border-t border-line px-4 py-3.5">
          <h2 className="flex flex-wrap items-center gap-2 text-[13px] font-semibold uppercase tracking-wider text-ink-secondary">
            {SEMANA_LONGA[semanaDe(dia.dia)]}, {ddmm(dia.dia)}
            {dia.hoje && <span className="rounded bg-petrol px-1.5 text-[10px] font-bold normal-case tracking-normal text-white">Hoje</span>}
            {dia.feriado && <span className="text-xs normal-case tracking-normal text-danger">{dia.feriado}</span>}
          </h2>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {dia.eventos.map((e, i) => (
              <span key={i} className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] font-medium ${COR_EVENTO[e.tipo]}`}>
                {e.rotulo}
                {e.detalhe && <span className="text-[11.5px] font-normal opacity-90">{e.detalhe}</span>}
              </span>
            ))}
            {dia.eventos.length === 0 && (
              <span className="text-sm text-ink-muted">
                {dia.naoUtil ? "Livre" : dia.periodo?.tipo === "FERIAS" ? "Férias" : dia.periodo?.tipo === "EXTERNAL" ? "Estágio externo" : "Rotina 7h–19h"}
              </span>
            )}
          </div>
          {dia.periodo && (
            <p className="mt-2.5 flex items-center gap-2 text-xs text-ink-secondary">
              <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-sm ${COR_PERIODO[dia.periodo.tipo]}`} />
              {dia.periodo.tipo === "FERIAS" ? "Férias" : `Estágio: ${dia.periodo.rotulo} (${ROTULO_TIPO[dia.periodo.tipo]})`}
            </p>
          )}
        </section>
      )}

      <ul aria-hidden="true" className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line px-4 py-2.5 text-[11px] text-ink-secondary">
        {(
          [
            ["Escala diária", COR_PONTO.diaria],
            ["Rotina", COR_PONTO.diurno],
            ["Noturno", COR_PONTO.noturno],
            ["Folga", COR_PONTO.folga],
          ] as const
        ).map(([r, c]) => (
          <li key={r} className="inline-flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${c}`} />
            {r}
          </li>
        ))}
      </ul>
    </div>
  );
}
