/** Tipos de pedido de folga oferecidos ao residente (a coordenação pode pedir ajustes na lista). */
export const TIPOS_PEDIDO = ["Folga", "Congresso ou curso", "Saúde", "Outro"] as const;

/** Rótulo do pedido que troca uma folga planejada por outra data. */
export const TIPO_TROCA = "Troca de folga planejada";

export const MAX_DIAS_PEDIDO = 60;

export const ROTULO_STATUS = {
  PENDING: "Pendente",
  APPROVED: "Aprovado",
  REJECTED: "Recusado",
  CANCELLED: "Cancelado",
} as const;
