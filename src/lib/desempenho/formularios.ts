/**
 * Formulários versionados do Desempenho (funções puras, sem banco nem sessão).
 *
 * Dois tipos: Avaliação (preceptores e coordenação avaliam os residentes; gera a nota
 * Ético-profissional) e Feedback (residentes avaliam o staff, de forma anônima).
 * Pergunta de nota: escala de 1 a 5 (na Avaliação, de Muito insatisfatório a Excelente; no Feedback,
 * de Nunca a Sempre, com "N/A Não observei"). Pergunta aberta: texto livre e opcional (só no
 * Feedback). Uma versão publicada nunca muda.
 */

export type TipoFormulario = "EVALUATION" | "FEEDBACK";
export const TIPOS_FORMULARIO: readonly TipoFormulario[] = ["EVALUATION", "FEEDBACK"];

export const ROTULO_TIPO: Record<TipoFormulario, string> = {
  EVALUATION: "Avaliação",
  FEEDBACK: "Feedback",
};

export const DESCRICAO_TIPO: Record<TipoFormulario, string> = {
  EVALUATION: "Preceptores e coordenação avaliam cada residente. Gera a nota Ético-profissional.",
  FEEDBACK: "Residentes avaliam cada preceptor e coordenador, de forma anônima.",
};

/** Caminho do tipo na URL (/desempenho/formularios/avaliacao). */
export const SLUG_TIPO: Record<TipoFormulario, string> = { EVALUATION: "avaliacao", FEEDBACK: "feedback" };

export function tipoDoSlug(slug: string): TipoFormulario | null {
  return TIPOS_FORMULARIO.find((t) => SLUG_TIPO[t] === slug) ?? null;
}

export type OpcaoEscala = { valor: number; rotulo: string };

/** Escala de 1 a 5 da Avaliação. */
export const ESCALA_LIKERT: readonly OpcaoEscala[] = [
  { valor: 1, rotulo: "Muito insatisfatório" },
  { valor: 2, rotulo: "Insatisfatório" },
  { valor: 3, rotulo: "Regular" },
  { valor: 4, rotulo: "Bom" },
  { valor: 5, rotulo: "Excelente" },
];

/** Escala de 1 a 5 do Feedback (frequência com que o preceptor faz o que a pergunta descreve). */
export const ESCALA_FREQUENCIA: readonly OpcaoEscala[] = [
  { valor: 1, rotulo: "Nunca" },
  { valor: 2, rotulo: "Raramente" },
  { valor: 3, rotulo: "Às vezes" },
  { valor: 4, rotulo: "Frequentemente" },
  { valor: 5, rotulo: "Sempre" },
];

export const ESCALA_DO_TIPO: Record<TipoFormulario, readonly OpcaoEscala[]> = {
  EVALUATION: ESCALA_LIKERT,
  FEEDBACK: ESCALA_FREQUENCIA,
};

/** Valor do campo e rótulo da opção "N/A Não observei" (só no Feedback; fica fora da média). */
export const VALOR_NA = "na";
export const ROTULO_NA = "Não observei";

/** Se as perguntas de nota aceitam "N/A Não observei". */
export function aceitaNaoObservei(tipo: TipoFormulario): boolean {
  return tipo === "FEEDBACK";
}

/** Se o formulário aceita perguntas abertas (texto livre). */
export function aceitaPerguntaAberta(tipo: TipoFormulario): boolean {
  return tipo === "FEEDBACK";
}

/**
 * Avisos fixos, mostrados a quem responde. Não são editáveis pela coordenação: garantem a
 * transparência sobre quem vê as respostas (LGPD).
 */
export const AVISOS_FIXOS: Record<TipoFormulario, string[]> = {
  EVALUATION: ["Só você e a coordenação veem a sua avaliação."],
  FEEDBACK: ["Este questionário é anônimo."],
};

export const LIMITES = {
  titulo: { min: 3, max: 120 },
  instrucoes: { max: 1000 },
  perguntas: { min: 1, max: 20 },
  tituloPergunta: { min: 2, max: 200 },
  descricaoPergunta: { max: 1500 },
  /** Resposta de uma pergunta aberta. */
  textoResposta: { max: 2000 },
} as const;

/** Nota (escala de 1 a 5) ou aberta (texto livre). */
export type TipoPergunta = "nota" | "aberta";

export type Pergunta = { tipo: TipoPergunta; titulo: string; descricao: string | null };

export type ConteudoFormulario = {
  titulo: string;
  instrucoes: string | null;
  permiteComentario: boolean;
  perguntas: Pergunta[];
};

/**
 * Descrição da pergunta em partes: a primeira linha aparece como texto e as demais como itens
 * (ex.: no Feedback, a primeira linha explica a dimensão e as seguintes são os pontos observados).
 */
export function partesDaDescricao(descricao: string | null): { texto: string | null; itens: string[] } {
  const linhas = (descricao ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^[-•*]\s*/, ""))
    .filter(Boolean);
  return { texto: linhas[0] ?? null, itens: linhas.slice(1) };
}

/** Limpa e valida o conteúdo enviado pelo editor. */
export function validarFormulario(
  entrada: {
    titulo: string;
    instrucoes: string;
    permiteComentario: boolean;
    perguntas: { tipo?: TipoPergunta; titulo: string; descricao: string }[];
  },
  tipoFormulario: TipoFormulario = "EVALUATION",
): { ok: ConteudoFormulario } | { erro: string } {
  const titulo = entrada.titulo.trim();
  if (titulo.length < LIMITES.titulo.min || titulo.length > LIMITES.titulo.max) {
    return { erro: `O título deve ter entre ${LIMITES.titulo.min} e ${LIMITES.titulo.max} caracteres.` };
  }
  const instrucoes = entrada.instrucoes.trim();
  if (instrucoes.length > LIMITES.instrucoes.max) {
    return { erro: `As instruções devem ter no máximo ${LIMITES.instrucoes.max} caracteres.` };
  }
  if (entrada.perguntas.length < LIMITES.perguntas.min) return { erro: "Inclua pelo menos uma pergunta." };
  if (entrada.perguntas.length > LIMITES.perguntas.max) {
    return { erro: `O formulário pode ter no máximo ${LIMITES.perguntas.max} perguntas.` };
  }

  const perguntas: Pergunta[] = [];
  for (const [i, p] of entrada.perguntas.entries()) {
    const t = p.titulo.trim();
    if (t.length < LIMITES.tituloPergunta.min || t.length > LIMITES.tituloPergunta.max) {
      return {
        erro: `Pergunta ${i + 1}: o título deve ter entre ${LIMITES.tituloPergunta.min} e ${LIMITES.tituloPergunta.max} caracteres.`,
      };
    }
    const descricao = p.descricao
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .join("\n");
    if (descricao.length > LIMITES.descricaoPergunta.max) {
      return { erro: `Pergunta ${i + 1}: a descrição deve ter no máximo ${LIMITES.descricaoPergunta.max} caracteres.` };
    }
    const tipo = p.tipo ?? "nota";
    if (tipo === "aberta" && !aceitaPerguntaAberta(tipoFormulario)) {
      return { erro: `Pergunta ${i + 1}: perguntas abertas só existem no Feedback.` };
    }
    perguntas.push({ tipo, titulo: t, descricao: descricao || null });
  }
  if (!perguntas.some((p) => p.tipo === "nota")) return { erro: "Inclua pelo menos uma pergunta de nota." };
  const titulos = perguntas.map((p) => p.titulo.toLocaleLowerCase("pt-BR"));
  if (new Set(titulos).size !== titulos.length) return { erro: "Há perguntas com o mesmo título." };

  return { ok: { titulo, instrucoes: instrucoes || null, permiteComentario: entrada.permiteComentario, perguntas } };
}

/** Se o rascunho é igual à versão publicada (publicar não mudaria nada). */
export function mesmoConteudo(a: ConteudoFormulario, b: ConteudoFormulario): boolean {
  return (
    a.titulo === b.titulo &&
    a.instrucoes === b.instrucoes &&
    a.permiteComentario === b.permiteComentario &&
    a.perguntas.length === b.perguntas.length &&
    a.perguntas.every(
      (p, i) => p.tipo === b.perguntas[i].tipo && p.titulo === b.perguntas[i].titulo && p.descricao === b.perguntas[i].descricao,
    )
  );
}
