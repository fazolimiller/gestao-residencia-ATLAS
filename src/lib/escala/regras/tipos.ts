/** Datas de calendário no formato aaaa-mm-dd (sem fuso). Tudo aqui são funções puras. */
export type Dia = string;

export type TipoPlantao = "H7_19" | "H7_22" | "STANDBY";

export type AnoResidencia = "ME1" | "ME2" | "ME3";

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
  | "PLANTAO_EM_FOLGA"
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
