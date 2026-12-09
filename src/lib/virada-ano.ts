/**
 * Virada do ano da residência (funções puras, testadas em virada-ano.test.ts).
 *
 * O ano da residência vai de 01/03 a 28 ou 29/02. Em 01/03, o R1 vira R2, o R2 vira R3 e o R3 conclui
 * (passa a egresso: perde as escalas e fica só com a consulta ao próprio histórico). A virada é
 * aplicada uma vez por ciclo, no primeiro acesso ao sistema a partir de 01/03; exceções (quem repete
 * o ano, licença que prorroga a residência) são corrigidas pela coordenação em Usuários › Alterar ano.
 */

export type AnoResidente = "R1" | "R2" | "R3";

/**
 * O ano do cadastro como ano da residência daqui. O Externo ("E", residente de outro programa) não tem:
 * fica fora da virada de 01/03 e do Desempenho (Histórico, Avaliação, Feedback, Faltas e Atrasos).
 */
export function anoDaCasa(ano: string): AnoResidente | null {
  return ano === "R1" || ano === "R2" || ano === "R3" ? ano : null;
}
/** Situação do residente: um dos anos ou egresso (concluiu a residência). */
export type SituacaoResidente = AnoResidente | "EGRESSO";

/** Ano (calendário) em que começou o ciclo da data `hojeIso` (aaaa-mm-dd, já no fuso de São Paulo). */
export function cicloDaData(hojeIso: string): number {
  const ano = Number(hojeIso.slice(0, 4));
  const mes = Number(hojeIso.slice(5, 7));
  return mes >= 3 ? ano : ano - 1;
}

/** Primeiro dia do ciclo (aaaa-mm-dd). */
export function inicioDoCiclo(ciclo: number): string {
  return `${ciclo}-03-01`;
}

/** Último dia do ciclo anterior (28 ou 29/02): a data de conclusão de quem era R3. */
export function fimDoCicloAnterior(ciclo: number): string {
  const d = new Date(Date.UTC(ciclo, 2, 1) - 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

/** Instante (UTC) em que o ciclo começa em São Paulo: 01/03 à 0h, que é 3h em UTC. */
export function instanteInicioDoCiclo(ciclo: number): Date {
  return new Date(Date.UTC(ciclo, 2, 1, 3));
}

export function proximaSituacao(ano: AnoResidente): SituacaoResidente {
  return ano === "R1" ? "R2" : ano === "R2" ? "R3" : "EGRESSO";
}

export type ResidenteParaVirada = {
  id: string;
  ano: AnoResidente;
  /** Início da residência (aaaa-mm-dd). */
  inicio: string;
  /** Quando a conta foi criada. */
  criadoEm: Date;
};

export type MudancaDeAno = { id: string; de: AnoResidente; para: SituacaoResidente };

/**
 * Quem muda na virada do `ciclo`. Ficam de fora os residentes que entraram no próprio ciclo
 * (início em 01/03 ou depois) e as contas criadas depois de o ciclo começar: a coordenação já
 * as cadastrou com o ano certo.
 */
export function mudancasDaVirada(residentes: readonly ResidenteParaVirada[], ciclo: number): MudancaDeAno[] {
  const inicio = inicioDoCiclo(ciclo);
  const instante = instanteInicioDoCiclo(ciclo).getTime();
  return residentes
    .filter((r) => r.inicio < inicio && r.criadoEm.getTime() < instante)
    .map((r) => ({ id: r.id, de: r.ano, para: proximaSituacao(r.ano) }));
}

/** Resumo em português para a notificação da coordenação. */
export function resumoDaVirada(mudancas: readonly MudancaDeAno[], ciclo: number): string {
  const conta = (de: AnoResidente) => mudancas.filter((m) => m.de === de).length;
  const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
  return (
    `Virada do ano ${ciclo}/${ciclo + 1} aplicada: ` +
    `${plural(conta("R1"), "R1 passou a R2", "R1 passaram a R2")}, ` +
    `${plural(conta("R2"), "R2 passou a R3", "R2 passaram a R3")} e ` +
    `${plural(conta("R3"), "R3 concluiu", "R3 concluíram")} a residência. Confira em Usuários e corrija as exceções.`
  );
}

// ---------------------------------------------------------------------------
// Ano do residente em outro ciclo (para fazer a escala de anos seguintes e consultar as passadas).
// O cadastro guarda só o ano de hoje; nos outros ciclos ele é calculado: quem é R1 hoje aparece
// como R2 no ciclo seguinte e como R3 no outro, e sai da escala depois do R3.
// ---------------------------------------------------------------------------

/** Tipo do cadastro: residente, egresso ou matriz (vaga de escala para um R1 que ainda não tem nome). */
export type TipoCadastroResidente = "RESIDENT" | "GRADUATE" | "PLACEHOLDER";
export type AnoComExterno = AnoResidente | "E";

const ANOS: readonly AnoResidente[] = ["R1", "R2", "R3"];

/**
 * Ciclo em que vale o ano guardado no cadastro. Residente: o ciclo de hoje (a virada já mudou o ano)
 * ou, se ainda vai começar, o ciclo do início. Matriz: o ciclo do início (ela não passa pela virada).
 * Egresso: o ciclo em que concluiu, quando era R3.
 */
export function cicloDeReferencia(
  c: { tipo: TipoCadastroResidente; inicio: string; fim: string | null },
  cicloAtual: number,
): number {
  const cicloInicio = cicloDaData(c.inicio);
  if (c.tipo === "GRADUATE" && c.fim) return cicloDaData(c.fim);
  if (c.tipo === "PLACEHOLDER") return cicloInicio;
  return Math.max(cicloAtual, cicloInicio);
}

/**
 * O ano no `ciclo` de quem tem `ano` no `cicloRef`. Vazio quando a pessoa ainda não começou ou já
 * concluiu nesse ciclo. O Externo é sempre "E" (o período dele é conferido pelas datas do cadastro).
 */
export function anoNoCiclo(ano: AnoComExterno, cicloRef: number, ciclo: number): AnoComExterno | null {
  if (ano === "E") return "E";
  const i = ANOS.indexOf(ano) + (ciclo - cicloRef);
  return i >= 0 && i < ANOS.length ? ANOS[i] : null;
}

/** Último dia do ciclo (28 ou 29/02 do ano seguinte). */
export function fimDoCiclo(ciclo: number): string {
  return fimDoCicloAnterior(ciclo + 1);
}

/** "2027/28": o ciclo de 01/03/2027 a 29/02/2028. */
export function rotuloDoCiclo(ciclo: number): string {
  return `${ciclo}/${String(ciclo + 1).slice(2)}`;
}
