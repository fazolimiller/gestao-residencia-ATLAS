/**
 * Rodadas da Avaliação e do Feedback (funções puras, sem banco nem sessão).
 *
 * Uma rodada é aberta pela coordenação em um período (quadrimestre na Avaliação, semestre no
 * Feedback), com prazo. A Avaliação termina quando todos respondem (ou optam por não avaliar alguém)
 * ou quando a coordenação a finaliza. O Feedback só termina quando a coordenação finaliza, depois de
 * aprovar ou invalidar cada resposta recebida. O prazo vencido não fecha a rodada: só a marca como
 * "Prazo vencido" e gera pendência.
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
 * Normaliza uma média da escala de 1 a 5 (Feedback) para a escala de 0 a 10 (linear):
 * 1 → 0; 2 → 2,5; 3 → 5; 4 → 7,5; 5 → 10. Arredonda para duas casas.
 */
export function likertParaNota(media: number): number {
  return arredondar((media - 1) * 2.5);
}

/**
 * Nota Ético-profissional (0 a 10) a partir das avaliações de um residente.
 * A nota de cada avaliador é a média dos pontos (1 a 10); a do residente é a média ponderada entre
 * os avaliadores (peso da coordenação e peso do preceptor nos parâmetros), sem conversão: a nota é a
 * própria média (arredondada para duas casas). Sem nenhuma avaliação, não há nota.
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
  return { nota: arredondar(soma / somaPesos), avaliacoes: quantidade };
}

/** Seção do formulário que gera a nota Prática provisória (ex.: "Avaliação psicomotora"). */
export function ehSecaoPsicomotora(secao: string | null): boolean {
  return secao !== null && /psicomot/i.test(secao);
}

export type NotasPorParte = { pratica: number[]; etica: number[] };

/**
 * Prática provisória: separa as notas de uma avaliação em Prática (seção psicomotora) e
 * Ético-profissional (as demais perguntas de nota).
 */
export function separarPorParte(itens: { secao: string | null; nota: number | null }[]): NotasPorParte {
  const da = (psicomotora: boolean) =>
    itens.filter((i) => ehSecaoPsicomotora(i.secao) === psicomotora && i.nota !== null).map((i) => i.nota!);
  return { pratica: da(true), etica: da(false) };
}

/** O formulário só gera as duas notas se tiver perguntas de nota nas duas partes. */
export function formularioDivisivel(perguntas: { tipo: "nota" | "aberta"; secao: string | null }[]): boolean {
  const notas = perguntas.filter((p) => p.tipo === "nota");
  return notas.some((p) => ehSecaoPsicomotora(p.secao)) && notas.some((p) => !ehSecaoPsicomotora(p.secao));
}

/**
 * Partes de uma média mantida ou copiada: segue até a avaliação original (que pode ser de várias
 * rodadas antes) e separa as notas dela. Sem original com as duas partes, a média geral vale para as duas.
 */
export function partesDaMantida(
  mantida: { media: number; rodadaId: string | null },
  buscar: (rodadaId: string) => { mantidaDe: string | null; itens: { secao: string | null; nota: number | null }[] } | undefined,
): NotasPorParte {
  const vistas = new Set<string>();
  let id = mantida.rodadaId;
  while (id !== null && !vistas.has(id)) {
    vistas.add(id);
    const origem = buscar(id);
    if (!origem) break;
    const partes = separarPorParte(origem.itens);
    if (partes.pratica.length > 0 && partes.etica.length > 0) return partes;
    id = origem.mantidaDe;
  }
  return { pratica: [mantida.media], etica: [mantida.media] };
}

/**
 * O que fazer com a Prática vinda da Avaliação quando o Histórico já tem uma: igual, nada muda;
 * diferente, só substitui com a confirmação da coordenação.
 */
export function gravaPratica(nova: number, atual: number | null, substituir: boolean): boolean {
  if (atual === null) return true;
  return Math.round(nova * 100) !== Math.round(atual * 100) && substituir;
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

/** Lê as notas (1 a 10) da Avaliação; devolve a primeira pergunta sem nota válida (1, 2, 3...). */
export function lerNotasAvaliacao(
  quantidade: number,
  valor: (posicao: number) => unknown,
): { ok: number[] } | { faltando: number } {
  const notas: number[] = [];
  for (let i = 1; i <= quantidade; i++) {
    const v = valor(i);
    const n = typeof v === "string" && /^(?:[1-9]|10)$/.test(v) ? Number(v) : NaN;
    if (!Number.isInteger(n)) return { faltando: i };
    notas.push(n);
  }
  return { ok: notas };
}

export type RespostaPergunta = { nota: number | null; texto: string | null };

/**
 * Lê as respostas de um formulário com perguntas de nota e abertas (o Feedback). Nota: "1" a "5" ou,
 * se `aceitaNA`, "na" (N/A Não observei, gravado sem nota). Aberta: texto opcional, sem espaços nas
 * pontas, no máximo 2000 caracteres (vazio vira nulo). Devolve a primeira pergunta de nota sem
 * resposta válida (1, 2, 3...) ou o erro de um texto longo demais.
 */
export function lerRespostas(
  perguntas: { tipo: "nota" | "aberta" }[],
  aceitaNA: boolean,
  valor: (posicao: number) => unknown,
): { ok: RespostaPergunta[] } | { faltando: number } | { erro: string } {
  const lidas: RespostaPergunta[] = [];
  for (const [i, p] of perguntas.entries()) {
    const v = valor(i + 1);
    if (p.tipo === "aberta") {
      const t = typeof v === "string" ? v.trim() : "";
      if (t.length > 2000) return { erro: `A resposta da pergunta ${i + 1} deve ter no máximo 2000 caracteres.` };
      lidas.push({ nota: null, texto: t || null });
      continue;
    }
    if (aceitaNA && v === "na") {
      lidas.push({ nota: null, texto: null });
      continue;
    }
    if (typeof v !== "string" || !/^[1-5]$/.test(v)) return { faltando: i + 1 };
    lidas.push({ nota: Number(v), texto: null });
  }
  return { ok: lidas };
}

/** Comentário opcional: sem espaços nas pontas, vazio vira nulo, no máximo 2000 caracteres. */
export function lerComentario(v: unknown): string | null | { erro: string } {
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (t.length > 2000) return { erro: "O comentário deve ter no máximo 2000 caracteres." };
  return t || null;
}

/**
 * Resultado do Feedback de um preceptor, na escala de 0 a 10 (como as notas dos residentes). Entram
 * só as respostas aprovadas pela coordenação (quem optou por não avaliar e as invalidadas ficam de
 * fora). A média de cada pergunta ignora o N/A (nota nula); a geral é a média das perguntas que
 * tiveram nota. Pergunta em que ninguém deu nota fica sem nota.
 */
export function resultadoFeedback(
  respostas: { notas: (number | null)[] }[],
  quantidadePerguntas: number,
): { medias: (number | null)[]; geral: number | null; respostas: number } {
  const brutas = Array.from({ length: quantidadePerguntas }, (_, i) => {
    const notas = respostas.map((r) => r.notas[i]).filter((n): n is number => typeof n === "number");
    return notas.length ? notas.reduce((s, n) => s + n, 0) / notas.length : null;
  });
  const comNota = brutas.filter((m): m is number => m !== null);
  const geral = comNota.length ? likertParaNota(comNota.reduce((s, m) => s + m, 0) / comNota.length) : null;
  return {
    medias: brutas.map((m) => (m === null ? null : likertParaNota(m))),
    geral,
    respostas: respostas.length,
  };
}

export type Julgamento = "PENDING" | "APPROVED" | "INVALIDATED";

/** Quantas respostas (Feedback ou Avaliação) aguardam julgamento, foram aprovadas e foram invalidadas. */
export function resumoJulgamento(julgamentos: (Julgamento | null)[]): {
  aguardando: number;
  aprovadas: number;
  invalidadas: number;
} {
  return {
    aguardando: julgamentos.filter((j) => j === "PENDING").length,
    aprovadas: julgamentos.filter((j) => j === "APPROVED").length,
    invalidadas: julgamentos.filter((j) => j === "INVALIDATED").length,
  };
}

/**
 * Julgamento com que uma resposta da Avaliação é gravada (inclusive ao ser alterada): a da coordenação
 * já nasce aprovada; a do preceptor aguarda a coordenação aprovar ou invalidar.
 */
export function julgamentoAoSalvarAvaliacao(papel: string): "APPROVED" | "PENDING" {
  return papel === "COORDINATOR" ? "APPROVED" : "PENDING";
}

/**
 * As notas Ético-profissional só podem ir ao Histórico quando nenhuma avaliação aguarda julgamento
 * (só as aprovadas entram na nota).
 */
export function motivoParaNaoPublicarNotas(aguardando: number): string | null {
  if (aguardando <= 0) return null;
  return aguardando === 1
    ? "Falta julgar 1 avaliação. Aprove ou invalide todas antes de publicar as notas."
    : `Faltam julgar ${aguardando} avaliações. Aprove ou invalide todas antes de publicar as notas.`;
}

/**
 * Se a coordenação ainda pode mudar o julgamento de uma resposta. Feedback: enquanto a rodada estiver
 * aberta. Avaliação: enquanto a rodada não for arquivada (depois de publicar as notas, uma mudança só
 * chega à nota do Histórico quando as notas forem publicadas de novo).
 */
export function julgamentoAberto(r: { tipo: "EVALUATION" | "FEEDBACK"; finalizada: boolean; arquivada: boolean }): boolean {
  return r.tipo === "FEEDBACK" ? !r.finalizada : !r.arquivada;
}

/**
 * O Feedback só pode ser finalizado quando nenhuma resposta recebida aguarda julgamento. Ao
 * finalizar, ninguém mais responde e cada preceptor passa a ver o próprio resultado.
 */
export function motivoParaNaoFinalizarFeedback(aguardando: number): string | null {
  if (aguardando <= 0) return null;
  return aguardando === 1
    ? "Falta julgar 1 resposta. Aprove ou invalide todas antes de finalizar."
    : `Faltam julgar ${aguardando} respostas. Aprove ou invalide todas antes de finalizar.`;
}

/**
 * Pendência de quem ainda precisa responder uma rodada aberta. Com o prazo em dia, aparece no
 * Início; depois do prazo, também no sino (a rodada continua aberta até todos responderem ou até a
 * coordenação finalizar).
 */
export function pendenciaDaRodada(
  r: { tipo: "EVALUATION" | "FEEDBACK"; rotuloPeriodo: string; prazo: string; faltam: number },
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
      ? `${nome} do ${r.rotuloPeriodo}: prazo vencido em ${prazo}. Ainda ${r.faltam === 1 ? "falta" : "faltam"} ${quem}.`
      : `${nome} do ${r.rotuloPeriodo}: ${quem} até ${prazo}.`,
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

// ---------------------------------------------------------------------------
// Avaliação: "Manter" a média anterior e "Salvar e ir para o próximo"
// ---------------------------------------------------------------------------

/**
 * Média de uma resposta da Avaliação (1 a 10, duas casas): a média mantida, se o avaliador usou
 * "Manter", ou a média das notas das perguntas. Sem notas (optou por não avaliar), não há média.
 */
export function mediaDaResposta(r: { mantida: number | null; notas: number[] }): number | null {
  if (r.mantida !== null) return r.mantida;
  if (r.notas.length === 0) return null;
  return arredondar(r.notas.reduce((a, b) => a + b, 0) / r.notas.length);
}

/**
 * Avaliação anterior que o "Manter" copia: a mais recente, antes da rodada atual, em que o avaliador
 * deu nota ao residente (as que ele pulou não contam; uma média mantida conta como nota). Só a média
 * é copiada, para não depender das perguntas, que podem mudar entre versões do formulário.
 */
export function avaliacaoAnterior<T extends { anoResidencia: number; numero: number; mantida: number | null; notas: number[] }>(
  respostas: T[],
  atual: { anoResidencia: number; numero: number },
): (T & { media: number }) | null {
  const antes = (r: T) =>
    r.anoResidencia < atual.anoResidencia || (r.anoResidencia === atual.anoResidencia && r.numero < atual.numero);
  const candidatas = respostas
    .filter(antes)
    .map((r) => ({ ...r, media: mediaDaResposta(r) }))
    .filter((r): r is T & { media: number } => r.media !== null)
    .sort((a, b) => b.anoResidencia - a.anoResidencia || b.numero - a.numero);
  return candidatas[0] ?? null;
}

/**
 * Próximo residente a avaliar depois de `atual`, na ordem da lista: o primeiro pendente que vem
 * depois dele; se não houver, volta ao começo da lista. Sem pendentes, devolve null.
 */
export function proximoPendente(ordem: string[], pendentes: Set<string>, atual: string): string | null {
  const i = ordem.indexOf(atual);
  const depois = [...ordem.slice(i + 1), ...ordem.slice(0, Math.max(i, 0))];
  return depois.find((id) => id !== atual && pendentes.has(id)) ?? null;
}

// ---------------------------------------------------------------------------
// O que o residente vê da própria Avaliação (depois que a coordenação publica as notas)
// ---------------------------------------------------------------------------

export type AvaliacaoDoResidente = {
  /** Média simples de cada pergunta de nota, na ordem (nula = ninguém deu nota a ela). */
  medias: (number | null)[];
  /** Avaliações com nota (inclui a média mantida; não inclui quem optou por não avaliar). */
  avaliacoes: number;
  /** Comentários na íntegra, sem autor, em ordem alfabética (a ordem não revela quem escreveu). */
  comentarios: string[];
};

/**
 * Resumo da Avaliação para o residente avaliado, sem nada que identifique quem avaliou. A média de
 * cada pergunta ignora N/A, quem optou por não avaliar e a média mantida (que não tem notas por
 * pergunta); a nota Ético-profissional (ponderada) continua no Histórico.
 */
export function avaliacaoParaResidente(
  quantidadePerguntas: number,
  respostas: { pulou: boolean; mantida: boolean; notasPorPergunta: (number | null)[]; comentario: string | null }[],
): AvaliacaoDoResidente {
  const validas = respostas.filter((r) => !r.pulou);
  const medias = Array.from({ length: quantidadePerguntas }, (_, i) => {
    const notas = validas
      .filter((r) => !r.mantida)
      .map((r) => r.notasPorPergunta[i])
      .filter((n): n is number => typeof n === "number");
    return notas.length === 0 ? null : arredondar(notas.reduce((a, b) => a + b, 0) / notas.length);
  });
  const comentarios = validas
    .map((r) => r.comentario?.trim() ?? "")
    .filter((c) => c !== "")
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
  return { medias, avaliacoes: validas.length, comentarios };
}
