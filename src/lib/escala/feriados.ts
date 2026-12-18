import { isoParaBr } from "@/lib/datas";

/**
 * Feriados nacionais do Brasil (funções puras). A coordenação pode editar,
 * remover ou acrescentar feriados (estaduais, municipais) na tela de cadastros.
 */
export type FeriadoSugerido = {
  /** Data no formato aaaa-mm-dd. */
  data: string;
  nome: string;
};

function dataIso(ano: number, mes: number, dia: number): string {
  return new Date(Date.UTC(ano, mes - 1, dia)).toISOString().slice(0, 10);
}

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
export function domingoDePascoa(ano: number): { mes: number; dia: number } {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return { mes, dia };
}

function somarDias(ano: number, mes: number, dia: number, dias: number): string {
  return new Date(Date.UTC(ano, mes - 1, dia + dias)).toISOString().slice(0, 10);
}

export function feriadosNacionais(ano: number): FeriadoSugerido[] {
  const { mes, dia } = domingoDePascoa(ano);
  const lista: FeriadoSugerido[] = [
    { data: dataIso(ano, 1, 1), nome: "Confraternização Universal" },
    { data: somarDias(ano, mes, dia, -48), nome: "Carnaval (segunda-feira)" },
    { data: somarDias(ano, mes, dia, -47), nome: "Carnaval (terça-feira)" },
    { data: somarDias(ano, mes, dia, -2), nome: "Sexta-feira Santa" },
    { data: dataIso(ano, 4, 21), nome: "Tiradentes" },
    { data: dataIso(ano, 5, 1), nome: "Dia do Trabalho" },
    { data: somarDias(ano, mes, dia, 60), nome: "Corpus Christi" },
    { data: dataIso(ano, 9, 7), nome: "Independência do Brasil" },
    { data: dataIso(ano, 10, 12), nome: "Nossa Senhora Aparecida" },
    { data: dataIso(ano, 11, 2), nome: "Finados" },
    { data: dataIso(ano, 11, 15), nome: "Proclamação da República" },
    { data: dataIso(ano, 11, 20), nome: "Dia da Consciência Negra" },
    { data: dataIso(ano, 12, 25), nome: "Natal" },
  ];
  return lista.sort((x, y) => x.data.localeCompare(y.data));
}

/**
 * Origem de um feriado cadastrado: "NACIONAL" se a data está na lista de feriados nacionais do ano
 * (a mesma da importação), "LOCAL" se não (estaduais e municipais, cadastrados à mão).
 */
export function origemFeriado(dataIso: string): "NACIONAL" | "LOCAL" {
  const ano = Number(dataIso.slice(0, 4));
  return feriadosNacionais(ano).some((f) => f.data === dataIso) ? "NACIONAL" : "LOCAL";
}

/**
 * Dias de um período de feriado, de `inicio` a `fim` (aaaa-mm-dd, ambos inclusos). `fim` vazio ou
 * igual a `inicio` = um dia só. Devolve `null` se o fim vier antes do início ou se o período passar
 * de `maxDias` (trava contra erro de digitação, não é regra da residência).
 */
export function diasDoPeriodo(inicio: string, fim: string | null | undefined, maxDias = 31): string[] | null {
  const a = Date.parse(`${inicio}T00:00:00Z`);
  const b = Date.parse(`${fim || inicio}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return null;
  const total = Math.round((b - a) / 86_400_000) + 1;
  if (total > maxDias) return null;
  return Array.from({ length: total }, (_, i) => new Date(a + i * 86_400_000).toISOString().slice(0, 10));
}

export type FeriadoDoDia = { id: string; dia: string; nome: string; origem: "NACIONAL" | "LOCAL" };
export type GrupoFeriado = { ids: string[]; inicio: string; fim: string; nome: string; origem: "NACIONAL" | "LOCAL" };

/**
 * Junta em um período os feriados locais de dias seguidos com o mesmo nome (cadastrados juntos como
 * período). Os nacionais ficam sempre um por dia. A lista deve vir em ordem de data.
 */
export function agruparFeriados(lista: FeriadoDoDia[]): GrupoFeriado[] {
  const grupos: GrupoFeriado[] = [];
  for (const f of lista) {
    const ultimo = grupos.at(-1);
    const seguinte =
      ultimo &&
      f.origem === "LOCAL" &&
      ultimo.origem === "LOCAL" &&
      ultimo.nome === f.nome &&
      Date.parse(`${f.dia}T00:00:00Z`) - Date.parse(`${ultimo.fim}T00:00:00Z`) === 86_400_000;
    if (seguinte) {
      ultimo.ids.push(f.id);
      ultimo.fim = f.dia;
    } else {
      grupos.push({ ids: [f.id], inicio: f.dia, fim: f.dia, nome: f.nome, origem: f.origem });
    }
  }
  return grupos;
}

/**
 * Aviso ao cadastrar feriado em dia que já tem escala diária (que não vale em feriado). A escala não
 * é apagada sozinha: a coordenação retira os residentes na Escala do mês. `dias` em aaaa-mm-dd.
 */
export function avisoEscalaDiariaNoFeriado(residentes: number, dias: string[]): string | null {
  if (residentes === 0 || dias.length === 0) return null;
  const lista = [...new Set(dias)].sort().map(isoParaBr).join(", ");
  const quem = residentes === 1 ? "Há 1 residente escalado" : `Há ${residentes} residentes escalados`;
  return `${quem} na escala diária em ${lista}. Retire na Escala do mês.`;
}
