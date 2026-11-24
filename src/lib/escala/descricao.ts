import type { Alerta, CodigoAlerta, Dia, TipoPlantao } from "@/lib/escala/regras";

export const ROTULO_TIPO_PLANTAO: Record<TipoPlantao, string> = {
  DAY: "Diurno (7h às 19h)",
  NIGHT: "Noturno (19h às 22h)",
  STANDBY: "Sobreaviso",
};

/** Rótulo curto para as células do calendário. */
export const ROTULO_CURTO_PLANTAO: Record<TipoPlantao, string> = {
  DAY: "7-19h",
  NIGHT: "19-22h",
  STANDBY: "Sobreaviso",
};

export const ROTULO_ALERTA: Record<CodigoAlerta, string> = {
  PLANTAO_SOBREPOSTO: "Plantões sobrepostos",
  DIURNO_EM_DIA_UTIL: "Plantão diurno em dia útil",
  PLANTAO_EM_FOLGA: "Plantão em dia de folga",
  PLANTAO_EM_FERIAS: "Plantão durante as férias",
  EXTERNO_EM_PLANTAO_INTERNO: "Estágio externo com plantão interno",
  ESTAGIOS_SOBREPOSTOS: "Estágios sobrepostos",
  FALTA_COBERTURA: "Falta residente na escala diária",
  RESIDENTE_INDISPONIVEL: "Residente indisponível na escala diária",
};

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
      return `${quem} tem mais de um plantão em ${quando}.`;
    case "DIURNO_EM_DIA_UTIL":
      return `Há plantão de 7h às 19h em ${quando}, dia útil. Nesse horário é rotina; confira se o plantão é necessário.`;
    case "PLANTAO_EM_FOLGA":
      return `${quem} está escalado(a) em ${quando}, dia de folga.`;
    case "PLANTAO_EM_FERIAS":
      return `${quem} está escalado(a) em ${quando}, durante as férias.`;
    case "EXTERNO_EM_PLANTAO_INTERNO":
      return `${quem} está em estágio externo e foi escalado(a) em plantão interno em ${quando}.`;
    case "ESTAGIOS_SOBREPOSTOS":
      return `${quem} tem estágios ou férias com datas sobrepostas a partir de ${quando}.`;
    case "FALTA_COBERTURA":
      return `${onde}: falta${(a.faltam ?? 1) > 1 ? "m" : ""} ${a.faltam ?? 1} residente${(a.faltam ?? 1) > 1 ? "s" : ""} em ${quando}.`;
    case "RESIDENTE_INDISPONIVEL":
      return `${onde}: ${quem} está em estágio ou férias em ${quando} e não pode cobrir.`;
  }
}
