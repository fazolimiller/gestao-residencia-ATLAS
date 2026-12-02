/** Datas de calendário no formato aaaa-mm-dd (sem fuso). Tudo aqui são funções puras. */
export type Dia = string;

/**
 * Em dia útil a rotina (7h às 19h) é de quem não está escalado em outro lugar e não é gravada.
 * Em sábado e feriado a rotina é escalada: MORNING (7h às 13h) ou DAY (7h às 19h).
 * NIGHT é o plantão de 19h às 22h. Domingo não tem escala.
 */
export type TipoPlantao = "DAY" | "MORNING" | "NIGHT";

export type AnoResidencia = "R1" | "R2" | "R3" | "E";

export type PlantaoAtribuido = {
  atribuicaoId: string;
  plantaoId: string;
  residenteId: string;
  data: Dia;
  tipo: TipoPlantao;
  /** O local do plantão é interno (hospital da residência)? */
  localInterno: boolean;
};

export type Periodo = {
  id: string;
  residenteId: string;
  tipo: "ESTAGIO" | "FERIAS";
  /** Só vale para estágios: o serviço é externo? */
  externo: boolean;
  inicio: Dia;
  fim: Dia;
};

/** Folga aprovada ou planejada (período inclusivo). */
export type Folga = {
  id: string;
  residenteId: string;
  inicio: Dia;
  fim: Dia;
  /** Se a folga nasceu de um plantão, não conta como conflito com ele. */
  atribuicaoOrigemId?: string | null;
};

export type LocalDiario = { id: string; nome: string; exigidos: number };

export type AtribuicaoDiaria = {
  id: string;
  data: Dia;
  localId: string;
  residenteId: string;
};

export type CodigoAlerta =
  | "PLANTAO_SOBREPOSTO"
  | "DIURNO_EM_DIA_UTIL"
  | "PLANTAO_EM_FERIAS"
  | "EXTERNO_EM_PLANTAO_INTERNO"
  | "ESTAGIOS_SOBREPOSTOS"
  | "FALTA_COBERTURA"
  | "RESIDENTE_INDISPONIVEL";

export type Alerta = {
  codigo: CodigoAlerta;
  residenteId?: string;
  localId?: string;
  data?: Dia;
  /** Quantos residentes faltam (cobertura diária). */
  faltam?: number;
  /** Ids dos registros envolvidos, para o usuário localizar. */
  referencias: string[];
};

export type RegraFolga = {
  ano: AnoResidencia;
  tipoDia: "SATURDAY" | "SUNDAY" | "HOLIDAY" | "NIGHT_SHIFT";
  dias: number;
  ativa: boolean;
};
