import type { EventoMinha, TipoPeriodo } from "@/lib/escala/minha";

/** Cores da Minha escala (calendário do computador, agenda e calendário do celular). */
export const COR_EVENTO: Record<EventoMinha["tipo"], string> = {
  diaria: "bg-active text-petrol-text",
  diurno: "bg-[#2e4a66] text-white",
  noturno: "bg-navy text-white",
  folga: "bg-success/10 text-success",
};

/** Cor do ponto de cada tipo de compromisso no calendário do celular. */
export const COR_PONTO: Record<EventoMinha["tipo"], string> = {
  diaria: "bg-petrol",
  diurno: "bg-[#2e4a66]",
  noturno: "bg-navy",
  folga: "bg-success",
};

export const COR_PERIODO: Record<TipoPeriodo, string> = {
  INTERNAL: "bg-petrol/55",
  EXTERNAL: "bg-navy",
  FERIAS: "bg-gold",
};
