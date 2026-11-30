/**
 * Retenção de dados (funções puras, testadas em retencao.test.ts).
 *
 * Política definida pelo responsável pelos dados (termo de uso, 30/11/2026): cada registro fica
 * guardado por até 5 anos a partir da data em que foi feito; o cadastro fica enquanto a conta
 * estiver ativa e por até 5 anos depois que ela for encerrada. Para mudar o prazo, altere
 * ANOS_DE_RETENCAO e o texto do termo (`src/lib/termo.ts`) juntos.
 */
export const ANOS_DE_RETENCAO = 5;

/**
 * Data limite (aaaa-mm-dd): o que é anterior a ela já passou do prazo. `hoje` em aaaa-mm-dd
 * (fuso de São Paulo). 29/02 recua para 28/02 quando o ano de destino não é bissexto.
 */
export function limiteDeRetencao(hoje: string, anos = ANOS_DE_RETENCAO): string {
  const ano = Number(hoje.slice(0, 4)) - anos;
  const mes = Number(hoje.slice(5, 7));
  const dia = Number(hoje.slice(8, 10));
  const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return `${ano}-${String(mes).padStart(2, "0")}-${String(Math.min(dia, ultimoDia)).padStart(2, "0")}`;
}

/** Instante (UTC) em que a data limite começa em São Paulo (0h, que é 3h em UTC). */
export function instanteDoLimite(limite: string): Date {
  return new Date(`${limite}T03:00:00Z`);
}

/** Data de calendário do limite, como gravada nas colunas DATE (meia-noite UTC). */
export function diaDoLimite(limite: string): Date {
  return new Date(`${limite}T00:00:00Z`);
}

/**
 * Um trabalho científico só expira quando não teve nenhuma atividade (alteração do trabalho, evento
 * no histórico ou documento atualizado) desde o limite: trabalho em andamento não é apagado.
 */
export function trabalhoExpirou(
  t: { atualizadoEm: Date; ultimaAtividade: Date | null; ultimoDocumento: Date | null },
  limite: Date,
): boolean {
  return [t.atualizadoEm, t.ultimaAtividade, t.ultimoDocumento].every((d) => d === null || d < limite);
}

/**
 * Conta encerrada há mais de 5 anos: desativada antes do limite, ou egresso que concluiu a residência
 * antes do limite (o egresso continua consultando o próprio histórico até lá).
 */
export function contaExpirou(
  c: { ativa: boolean; desativadaEm: Date | null; egresso: boolean; conclusao: Date | null },
  limite: Date,
  diaLimite: Date,
): boolean {
  if (!c.ativa) return c.desativadaEm !== null && c.desativadaEm < limite;
  return c.egresso && c.conclusao !== null && c.conclusao < diaLimite;
}
