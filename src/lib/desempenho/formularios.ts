/**
 * Formulários versionados do Desempenho (funções puras, sem banco nem sessão).
 *
 * Dois tipos: Avaliação (preceptores e coordenação avaliam os residentes; gera a nota
 * Ético-profissional) e Feedback (residentes avaliam o staff, de forma anônima).
 * Pergunta de nota: na Avaliação, escala de 1 (Muito insatisfatório) a 10 (Excelente); no Feedback,
 * de 1 a 5, de Nunca a Sempre, com "N/A Não observei". Pergunta aberta: texto livre e opcional (só no
 * Feedback). As perguntas podem ser agrupadas em seções. Uma versão publicada nunca muda.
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

/** Escala de 1 a 10 da Avaliação: só as pontas têm rótulo (1 Muito insatisfatório, 10 Excelente). */
export const ESCALA_AVALIACAO: readonly OpcaoEscala[] = Array.from({ length: 10 }, (_, i) => ({
  valor: i + 1,
  rotulo: i === 0 ? "Muito insatisfatório" : i === 9 ? "Excelente" : "",
}));

/** Escala de 1 a 5 do Feedback (frequência com que o preceptor faz o que a pergunta descreve). */
export const ESCALA_FREQUENCIA: readonly OpcaoEscala[] = [
  { valor: 1, rotulo: "Nunca" },
  { valor: 2, rotulo: "Raramente" },
  { valor: 3, rotulo: "Às vezes" },
  { valor: 4, rotulo: "Frequentemente" },
  { valor: 5, rotulo: "Sempre" },
];

export const ESCALA_DO_TIPO: Record<TipoFormulario, readonly OpcaoEscala[]> = {
  EVALUATION: ESCALA_AVALIACAO,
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
  EVALUATION: [
    "A coordenação vê a sua avaliação com o seu nome. O residente avaliado vê só a média de cada pergunta e os comentários, sem saber quem avaliou.",
  ],
  FEEDBACK: ["Este questionário é anônimo."],
};

/** Aviso fixo junto ao campo de comentário (só na Avaliação; não editável pela coordenação). */
export const AVISO_COMENTARIO: Partial<Record<TipoFormulario, string>> = {
  EVALUATION:
    "O residente avaliado terá acesso a este comentário na íntegra depois que as notas forem publicadas. Para ele, o comentário é anônimo; a coordenação vê quem escreveu.",
};

export const LIMITES = {
  titulo: { min: 3, max: 120 },
  instrucoes: { max: 1000 },
  perguntas: { min: 1, max: 20 },
  tituloPergunta: { min: 2, max: 200 },
  descricaoPergunta: { max: 1500 },
  secao: { max: 120 },
  /** Resposta de uma pergunta aberta. */
  textoResposta: { max: 2000 },
} as const;

/** Nota (escala do tipo de formulário) ou aberta (texto livre). */
export type TipoPergunta = "nota" | "aberta";

/** `secao`: título da seção a que a pergunta pertence (nulo = sem seção). */
export type Pergunta = { tipo: TipoPergunta; titulo: string; descricao: string | null; secao: string | null };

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
    perguntas: { tipo?: TipoPergunta; titulo: string; descricao: string; secao?: string }[];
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
    const secao = (p.secao ?? "").trim().replace(/\s+/g, " ");
    if (secao.length > LIMITES.secao.max) {
      return { erro: `Pergunta ${i + 1}: a seção deve ter no máximo ${LIMITES.secao.max} caracteres.` };
    }
    perguntas.push({ tipo, titulo: t, descricao: descricao || null, secao: secao || null });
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
      (p, i) =>
        p.tipo === b.perguntas[i].tipo &&
        p.titulo === b.perguntas[i].titulo &&
        p.descricao === b.perguntas[i].descricao &&
        p.secao === b.perguntas[i].secao,
    )
  );
}

/**
 * Perguntas agrupadas por seção, na ordem do formulário: perguntas seguidas com a mesma seção formam
 * um grupo (seção nula = grupo sem título). `indice` é a posição da pergunta no formulário (0, 1, 2...).
 */
export function gruposPorSecao<P extends { secao: string | null }>(
  perguntas: P[],
): { secao: string | null; perguntas: { pergunta: P; indice: number }[] }[] {
  const grupos: { secao: string | null; perguntas: { pergunta: P; indice: number }[] }[] = [];
  perguntas.forEach((pergunta, indice) => {
    const ultimo = grupos.at(-1);
    if (ultimo && ultimo.secao === pergunta.secao) ultimo.perguntas.push({ pergunta, indice });
    else grupos.push({ secao: pergunta.secao, perguntas: [{ pergunta, indice }] });
  });
  return grupos;
}
