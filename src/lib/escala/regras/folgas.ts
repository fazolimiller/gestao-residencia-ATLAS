import { diaDaSemanaNumero, somarDias } from "./datas";
import type { AnoResidencia, Dia, RegraFolga, TipoPlantao } from "./tipos";

/**
 * Folga planejada: dado um plantão presencial, devolve os dias de folga que as regras
 * (editáveis pela coordenação) determinam. Várias regras podem valer ao mesmo tempo
 * (ex.: plantão noturno de sábado); datas repetidas são unificadas.
 */
export function folgasPlanejadas(args: {
  regras: RegraFolga[];
  ano: AnoResidencia;
  data: Dia;
  tipo: TipoPlantao;
  feriados: ReadonlySet<Dia>;
}): Dia[] {
  const { regras, ano, data, tipo, feriados } = args;
  const semana = diaDaSemanaNumero(data);
  const aplicaveis = new Set<RegraFolga["tipoDia"]>();
  if (semana === 6) aplicaveis.add("SATURDAY");
  if (semana === 0) aplicaveis.add("SUNDAY");
  if (feriados.has(data)) aplicaveis.add("HOLIDAY");
  if (tipo === "NIGHT") aplicaveis.add("NIGHT_SHIFT");

  const dias = new Set<Dia>();
  for (const r of regras) {
    if (!r.ativa || r.ano !== ano || !aplicaveis.has(r.tipoDia) || r.dias < 1) continue;
    dias.add(somarDias(data, r.dias));
  }
  return [...dias].sort();
}

const NOMES_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/**
 * Traduz uma regra para a tela: "sábado + 2 → segunda", "Folga no dia seguinte", "Sem folga".
 * Sábado e domingo têm dia fixo; feriado e noturno dependem da data, então dizem só a distância.
 */
export function descreverRegra(tipoDia: RegraFolga["tipoDia"], dias: number): string {
  if (dias < 1) return "Sem folga";
  const base = tipoDia === "SATURDAY" ? 6 : tipoDia === "SUNDAY" ? 0 : null;
  if (base === null) return dias === 1 ? "Folga no dia seguinte" : `Folga ${dias} dias depois`;
  return `${NOMES_SEMANA[base]} + ${dias} → ${NOMES_SEMANA[(base + dias) % 7]}`;
}

export type FolgaPlanejadaExistente = {
  id: string;
  dia: Dia;
  /** APPROVED: valendo; CANCELLED: trocada (troca aprovada) ou removida pela coordenação. */
  status: "APPROVED" | "CANCELLED" | "PENDING" | "REJECTED";
  /** Há um pedido de troca aguardando decisão que aponta para esta folga. */
  emTroca: boolean;
};

/**
 * Recálculo das folgas planejadas de um plantão sem desfazer decisões já tomadas:
 * - folga cancelada (trocada ou removida) não volta: o dia fica protegido;
 * - folga com pedido de troca em análise é mantida (o pedido continua apontando para ela);
 * - as demais folgas valendo são apagadas e recriadas pela regra atual.
 * `diasPelaRegra` já vem sem os dias que caem em férias.
 */
export function planoDeRecalculo(
  existentes: readonly FolgaPlanejadaExistente[],
  diasPelaRegra: readonly Dia[],
): { apagar: string[]; criar: Dia[] } {
  const protegidas = existentes.filter((e) => e.status === "CANCELLED" || e.emTroca);
  const diasProtegidos = new Set(protegidas.map((e) => e.dia));
  const apagar = existentes.filter((e) => e.status === "APPROVED" && !e.emTroca).map((e) => e.id);
  const criar = [...new Set(diasPelaRegra)].filter((d) => !diasProtegidos.has(d)).sort();
  return { apagar, criar };
}
