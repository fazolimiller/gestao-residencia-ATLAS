/**
 * Formulários versionados do Desempenho (funções puras, sem banco nem sessão).
 *
 * Dois tipos: Avaliação (preceptores e coordenação avaliam os residentes; gera a nota
 * Ético-profissional) e Feedback (residentes avaliam o staff, de forma anônima na tela).
 * Cada pergunta recebe uma nota de 1 a 5. Uma versão publicada nunca muda.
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

/** Escala de 1 a 5 usada em todas as perguntas. */
export const ESCALA_LIKERT = [
  { valor: 1, rotulo: "Muito insatisfatório" },
  { valor: 2, rotulo: "Insatisfatório" },
  { valor: 3, rotulo: "Regular" },
  { valor: 4, rotulo: "Bom" },
  { valor: 5, rotulo: "Excelente" },
] as const;

/**
 * Avisos fixos, mostrados a quem responde. Não são editáveis pela coordenação: garantem a
 * transparência sobre o anonimato do Feedback (LGPD) e para onde vão os comentários.
 */
export const AVISOS_FIXOS: Record<TipoFormulario, string[]> = {
  EVALUATION: ["Só você e a coordenação veem a sua avaliação."],
  FEEDBACK: [
    "Suas respostas são anônimas para o preceptor. A coordenação pode identificar o autor somente em situações excepcionais, com registro em auditoria.",
    "Os comentários serão enviados diretamente ao preceptor.",
  ],
};

export const LIMITES = {
  titulo: { min: 3, max: 120 },
  instrucoes: { max: 1000 },
  perguntas: { min: 1, max: 20 },
  tituloPergunta: { min: 2, max: 200 },
  descricaoPergunta: { max: 1500 },
} as const;

export type Pergunta = { titulo: string; descricao: string | null };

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
export function validarFormulario(entrada: {
  titulo: string;
  instrucoes: string;
  permiteComentario: boolean;
  perguntas: { titulo: string; descricao: string }[];
}): { ok: ConteudoFormulario } | { erro: string } {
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
    perguntas.push({ titulo: t, descricao: descricao || null });
  }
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
    a.perguntas.every((p, i) => p.titulo === b.perguntas[i].titulo && p.descricao === b.perguntas[i].descricao)
  );
}
