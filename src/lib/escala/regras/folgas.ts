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
  if (tipo === "STANDBY") return [];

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
