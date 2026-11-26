/**
 * Rodadas da Avaliação e do Feedback (funções puras, sem banco nem sessão).
 *
 * Uma rodada é aberta pela coordenação em um quadrimestre, com prazo. Ela termina quando todos
 * respondem (ou optam por não avaliar alguém) ou quando a coordenação a finaliza. O prazo vencido
 * não fecha a rodada: só a marca como "Prazo vencido" e gera pendência.
 */
import { arredondar } from "./notas";
import type { ParametrosDesempenho, SituacaoFormulario } from "./regras";

export type PapelAvaliador = "COORDINATOR" | "PRECEPTOR";

/** Situação da rodada para exibir (o mesmo selo da tela de Quadrimestres). */
export function situacaoRodada(
  rodada: { finalizada: boolean; prazo: string } | null,
  hoje: string,
): SituacaoFormulario {
  if (!rodada) return "nao_aberto";
  if (rodada.finalizada) return "finalizado";
  return hoje > rodada.prazo ? "prazo_vencido" : "aberto";
}

/**
 * Normaliza uma média da escala de 1 a 5 para a escala de 0 a 10 (linear):
 * 1 → 0; 2 → 2,5; 3 (Regular) → 5; 4 → 7,5; 5 → 10. Arredonda para duas casas.
 */
export function likertParaNota(media: number): number {
  return arredondar((media - 1) * 2.5);
}

/**
 * Nota Ético-profissional (0 a 10) a partir das avaliações de um residente.
 * A nota de cada avaliador é a média dos pontos (1 a 5); a do residente é a média ponderada entre
 * os avaliadores (peso da coordenação e peso do preceptor nos parâmetros), normalizada para 0 a 10.
 * Sem nenhuma avaliação, não há nota.
 */
export function notaEticaPonderada(
  avaliacoes: { papel: PapelAvaliador; notas: number[] }[],
  pesos: Pick<ParametrosDesempenho, "pesoCoordenador" | "pesoPreceptor">,
): { nota: number | null; avaliacoes: number } {
  let soma = 0;
  let somaPesos = 0;
  let quantidade = 0;
  for (const a of avaliacoes) {
    if (a.notas.length === 0) continue;
    const mediaAvaliador = a.notas.reduce((x, y) => x + y, 0) / a.notas.length;
    const peso = a.papel === "COORDINATOR" ? pesos.pesoCoordenador : pesos.pesoPreceptor;
    soma += mediaAvaliador * peso;
    somaPesos += peso;
    quantidade++;
  }
  if (somaPesos === 0) return { nota: null, avaliacoes: 0 };
  return { nota: likertParaNota(soma / somaPesos), avaliacoes: quantidade };
}

/**
 * Progresso da rodada: cada respondente deve responder (ou optar por não avaliar) cada alvo,
 * exceto a si mesmo. Devolve quantas respostas faltam por respondente.
 */
export function progressoRodada(
  respondentes: string[],
  alvos: string[],
  respondidas: { respondente: string; alvo: string }[],
): { esperadas: number; feitas: number; completa: boolean; faltamPorRespondente: Map<string, number> } {
  const feitasSet = new Set(respondidas.map((r) => `${r.respondente}|${r.alvo}`));
  const faltamPorRespondente = new Map<string, number>();
  let esperadas = 0;
  let feitas = 0;
  for (const r of respondentes) {
    let faltam = 0;
    for (const a of alvos) {
      if (a === r) continue;
      esperadas++;
      if (feitasSet.has(`${r}|${a}`)) feitas++;
      else faltam++;
    }
    faltamPorRespondente.set(r, faltam);
  }
  return { esperadas, feitas, completa: esperadas > 0 && feitas === esperadas, faltamPorRespondente };
}

/** Lê as notas (1 a 5) de todas as perguntas; devolve a primeira pergunta sem nota válida (1, 2, 3...). */
export function lerNotasLikert(
  quantidade: number,
  valor: (posicao: number) => unknown,
): { ok: number[] } | { faltando: number } {
  const notas: number[] = [];
  for (let i = 1; i <= quantidade; i++) {
    const v = valor(i);
    const n = typeof v === "string" && /^[1-5]$/.test(v) ? Number(v) : NaN;
    if (!Number.isInteger(n)) return { faltando: i };
    notas.push(n);
  }
  return { ok: notas };
}

/** Comentário opcional: sem espaços nas pontas, vazio vira nulo, no máximo 2000 caracteres. */
export function lerComentario(v: unknown): string | null | { erro: string } {
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (t.length > 2000) return { erro: "O comentário deve ter no máximo 2000 caracteres." };
  return t || null;
}

/**
 * Resultado do Feedback de um preceptor, na escala de 0 a 10 (como as notas dos residentes): média de
 * cada pergunta normalizada, média geral e quantas respostas entraram (quem optou por não avaliar
 * fica de fora).
 */
export function resultadoFeedback(
  respostas: { notas: number[] }[],
  quantidadePerguntas: number,
): { medias: (number | null)[]; geral: number | null; respostas: number } {
  const validas = respostas.filter((r) => r.notas.length === quantidadePerguntas);
  if (validas.length === 0) {
    return { medias: Array.from({ length: quantidadePerguntas }, () => null), geral: null, respostas: 0 };
  }
  const brutas = Array.from(
    { length: quantidadePerguntas },
    (_, i) => validas.reduce((s, r) => s + r.notas[i], 0) / validas.length,
  );
  const geral = brutas.reduce((s, m) => s + m, 0) / quantidadePerguntas;
  return { medias: brutas.map(likertParaNota), geral: likertParaNota(geral), respostas: validas.length };
}

/**
 * Pendência de quem ainda precisa responder uma rodada aberta. Com o prazo em dia, aparece no
 * Início; depois do prazo, também no sino (a rodada continua aberta até todos responderem ou até a
 * coordenação finalizar).
 */
export function pendenciaDaRodada(
  r: { tipo: "EVALUATION" | "FEEDBACK"; rotuloQuadrimestre: string; prazo: string; faltam: number },
  hoje: string,
): { vencida: boolean; mensagem: string } | null {
  if (r.faltam <= 0) return null;
  const vencida = hoje > r.prazo;
  const [a, m, d] = r.prazo.split("-");
  const prazo = `${d}/${m}/${a}`;
  const quem =
    r.tipo === "EVALUATION"
      ? `${r.faltam} ${r.faltam === 1 ? "residente" : "residentes"} para avaliar`
      : `${r.faltam} ${r.faltam === 1 ? "pessoa" : "pessoas"} do staff para avaliar`;
  const nome = r.tipo === "EVALUATION" ? "Avaliação" : "Feedback";
  return {
    vencida,
    mensagem: vencida
      ? `${nome} do ${r.rotuloQuadrimestre}: prazo vencido em ${prazo}. Ainda ${r.faltam === 1 ? "falta" : "faltam"} ${quem}.`
      : `${nome} do ${r.rotuloQuadrimestre}: ${quem} até ${prazo}.`,
  };
}

/** Ano pedido na URL, se for um dos oferecidos (o atual e os cinco seguintes); senão, o atual. */
export function escolherAno(pedido: unknown, anos: number[], anoAtual: number): number {
  const n = typeof pedido === "string" && /^\d{4}$/.test(pedido) ? Number(pedido) : NaN;
  return anos.includes(n) ? n : anoAtual;
}

/** Rodadas do ano escolhido; arquivadas só aparecem no filtro "Arquivados" (e só elas). */
export function filtrarRodadas<T extends { anoResidencia: number; arquivadaEm: Date | null }>(
  rodadas: T[],
  filtro: { ano: number; arquivados: boolean },
): T[] {
  return rodadas.filter((r) => r.anoResidencia === filtro.ano && (r.arquivadaEm !== null) === filtro.arquivados);
}
