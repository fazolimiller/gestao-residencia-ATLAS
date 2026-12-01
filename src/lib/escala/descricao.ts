import type { Alerta, CodigoAlerta, Dia } from "@/lib/escala/regras";

/** Rótulo curto para as células do calendário. */
export const ROTULO_ALERTA: Record<CodigoAlerta, string> = {
  PLANTAO_SOBREPOSTO: "Escalado duas vezes no mesmo horário",
  DIURNO_EM_DIA_UTIL: "Rotina escalada em dia útil",
  PLANTAO_EM_FERIAS: "Escalado durante as férias",
  EXTERNO_EM_PLANTAO_INTERNO: "Estágio externo escalado no hospital",
  ESTAGIOS_SOBREPOSTOS: "Estágios sobrepostos",
  FALTA_COBERTURA: "Falta residente na escala diária",
  RESIDENTE_INDISPONIVEL: "Residente indisponível na escala diária",
};

/** Rótulo e horário de cada turno gravado como plantão: rotina de sábado/feriado e noturno. */
export const TURNO_ESCALADO = {
  DAY: { rotulo: "Rotina", horario: "7h–19h" },
  MORNING: { rotulo: "Rotina", horario: "7h–13h" },
  NIGHT: { rotulo: "Noturno", horario: "19h–22h" },
} as const;

const NOMES_MES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

/** "2026-12" vira "dezembro de 2026". */
export function nomeDoMes(mes: string): string {
  const [ano, m] = mes.split("-").map(Number);
  return `${NOMES_MES[m - 1]} de ${ano}`;
}

/** dd/mm/aaaa a partir de aaaa-mm-dd. */
export function dataCurta(dia: Dia): string {
  const [a, m, d] = dia.split("-");
  return `${d}/${m}/${a}`;
}

type Nomes = { residentes: Map<string, string>; locais: Map<string, string> };

export function descreverAlerta(a: Alerta, nomes: Nomes): string {
  const quem = a.residenteId ? (nomes.residentes.get(a.residenteId) ?? "Residente") : "";
  const onde = a.localId ? (nomes.locais.get(a.localId) ?? "local") : "";
  const quando = a.data ? dataCurta(a.data) : "";

  switch (a.codigo) {
    case "PLANTAO_SOBREPOSTO":
      return `${quem} está escalado(a) duas vezes no mesmo horário em ${quando}.`;
    case "DIURNO_EM_DIA_UTIL":
      return `Há rotina escalada em ${quando}, dia útil. Em dia útil a rotina é de todos os que não estão escalados; confira se é necessária.`;
    case "PLANTAO_EM_FERIAS":
      return `${quem} está escalado(a) em ${quando}, durante as férias.`;
    case "EXTERNO_EM_PLANTAO_INTERNO":
      return `${quem} está em estágio externo e foi escalado(a) na rotina ou no noturno em ${quando}.`;
    case "ESTAGIOS_SOBREPOSTOS":
      return `${quem} tem estágios ou férias com datas sobrepostas a partir de ${quando}.`;
    case "FALTA_COBERTURA":
      return `${onde}: falta${(a.faltam ?? 1) > 1 ? "m" : ""} ${a.faltam ?? 1} residente${(a.faltam ?? 1) > 1 ? "s" : ""} em ${quando}.`;
    case "RESIDENTE_INDISPONIVEL":
      return `${onde}: ${quem} está de férias ou em estágio externo em ${quando} e não pode cobrir.`;
  }
}
