/**
 * Apresentação da auditoria (funções puras): o código técnico da ação vira um rótulo em português,
 * com a área do sistema, e o resumo guardado (sem dados pessoais) vira uma linha de detalhe.
 */

export type AreaAuditoria = "ESCALAS" | "CIENTIFICO" | "DESEMPENHO" | "CONTAS" | "AVISOS" | "OUTRAS";

export const ROTULO_AREA: Record<AreaAuditoria, string> = {
  ESCALAS: "Escalas",
  CIENTIFICO: "Científico",
  DESEMPENHO: "Desempenho",
  CONTAS: "Contas",
  AVISOS: "Avisos",
  OUTRAS: "Outras",
};

/** Prefixo da ação (antes do primeiro ponto) e a área a que pertence. */
const AREA_POR_PREFIXO: Record<string, AreaAuditoria> = {
  escala: "ESCALAS",
  diaria: "ESCALAS",
  plantao: "ESCALAS",
  rodizio: "ESCALAS",
  folga: "ESCALAS",
  folgas: "ESCALAS",
  regra_folga: "ESCALAS",
  troca: "ESCALAS",
  feriado: "ESCALAS",
  servico: "ESCALAS",
  projeto: "CIENTIFICO",
  documento: "CIENTIFICO",
  pasta: "CIENTIFICO",
  relatorio: "CIENTIFICO",
  rodada: "DESEMPENHO",
  formulario: "DESEMPENHO",
  notas: "DESEMPENHO",
  nota_etica: "DESEMPENHO",
  quadrimestre: "DESEMPENHO",
  parametros_desempenho: "DESEMPENHO",
  feedback: "DESEMPENHO",
  ocorrencia: "DESEMPENHO",
  faltas: "DESEMPENHO",
  usuario: "CONTAS",
  matriz: "CONTAS",
  primeiro_acesso: "CONTAS",
  conta_google: "CONTAS",
  residencia: "CONTAS",
  perfil: "CONTAS",
  aviso: "AVISOS",
};

/** Prefixos de cada área (para filtrar no banco por "começa com"). */
export function prefixosDaArea(area: AreaAuditoria): string[] {
  return Object.entries(AREA_POR_PREFIXO)
    .filter(([, a]) => a === area)
    .map(([p]) => `${p}.`);
}

const ROTULOS: Record<string, string> = {
  "aviso.publicado": "Aviso publicado",
  "aviso.editado": "Aviso editado",
  "aviso.excluido": "Aviso excluído",
  "aviso.fixado": "Aviso fixado",
  "aviso.desafixado": "Aviso desafixado",
  "aviso.automatico_editado": "Aviso automático editado",
  "diaria.criada": "Escala diária atribuída",
  "diaria.removida": "Escala diária removida",
  "plantao.atribuido": "Plantão atribuído",
  "plantao.desatribuido": "Plantão removido",
  "rodizio.criado": "Estágio ou férias criado",
  "rodizio.editado": "Estágio ou férias editado",
  "rodizio.excluido": "Estágio ou férias excluído",
  "rodizio.exportado": "Quadro de rodízio exportado em PDF",
  "escala.edicao_liberada": "Edição da escala liberada para residente",
  "escala.edicao_encerrada": "Liberação da escala encerrada",
  "escala.publicada": "Escala do mês publicada",
  "escala.exportada": "Escala do mês exportada em PDF",
  "escala.individual_exportada": "Escala individual exportada em PDF",
  "folga.pedida": "Folga pedida",
  "folga.aprovada": "Pedido de folga aprovado",
  "folga.recusada": "Pedido de folga recusado",
  "folga.cancelada": "Pedido de folga cancelado",
  "folga.registrada": "Folga registrada na escala",
  "troca.respondida": "Pedido de troca respondido",
  "troca.excluida": "Pedido de troca excluído",
  "folga.removida": "Folga removida da escala",
  "folgas.recalculadas": "Folgas recalculadas",
  "regra_folga.editada": "Regra de folga editada",
  "regra_folga.confirmada": "Valores de exemplo das regras confirmados",
  "feriado.criado": "Feriado cadastrado",
  "feriado.excluido": "Feriado excluído",
  "feriado.importado": "Feriados nacionais importados",
  "servico.criado": "Serviço cadastrado",
  "servico.editado": "Serviço editado",
  "servico.desativado": "Serviço desativado",
  "servico.reativado": "Serviço reativado",
  "servico.excluido": "Serviço excluído",
  "projeto.criado": "Trabalho científico criado",
  "projeto.excluido": "Trabalho científico excluído",
  "documento.excluido": "Documento apagado",
  "pasta.criada": "Pasta criada",
  "pasta.renomeada": "Pasta renomeada",
  "pasta.excluida": "Pasta apagada",
  "relatorio.cientifico.exportado": "Relatório do Científico exportado",
  "rodada.aberta": "Rodada aberta",
  "rodada.finalizada": "Rodada finalizada",
  "rodada.arquivada": "Rodada arquivada",
  "rodada.desarquivada": "Rodada desarquivada",
  "rodada.excluida": "Rodada excluída",
  "formulario.rascunho_salvo": "Rascunho de formulário salvo",
  "formulario.rascunho_descartado": "Rascunho de formulário descartado",
  "formulario.publicado": "Nova versão de formulário publicada",
  "notas.lancadas": "Notas lançadas no Histórico",
  "nota_etica.publicada": "Notas Ético-profissional publicadas",
  "avaliacao.medias_copiadas": "Médias anteriores dos preceptores copiadas",
  "quadrimestre.criado": "Quadrimestre criado",
  "quadrimestre.excluido": "Quadrimestre excluído",
  "parametros_desempenho.editados": "Parâmetros do Desempenho editados",
  "feedback.autor_identificado": "Autor de feedback identificado",
  "feedback.resposta_aprovada": "Resposta do Feedback aprovada",
  "feedback.resposta_invalidada": "Resposta do Feedback invalidada",
  "ocorrencia.respondida": "Ocorrência respondida",
  "ocorrencia.autor_identificado": "Autor de ocorrência anônima identificado",
  "faltas.registrado": "Falta ou atraso registrado pela coordenação",
  "faltas.aceito": "Falta ou atraso aceito na apreciação",
  "faltas.recusado": "Falta ou atraso recusado na apreciação",
  "faltas.editado": "Falta ou atraso editado",
  "faltas.excluido": "Falta ou atraso excluído",
  "usuario.criado": "Conta criada",
  "matriz.aberta": "Matrizes de escala abertas",
  "matriz.excluida": "Matriz de escala excluída",
  "usuario.desativado": "Conta desativada",
  "usuario.reativado": "Conta reativada",
  "usuario.excluido": "Conta excluída",
  "usuario.senha_redefinida": "Senha redefinida",
  "primeiro_acesso.concluido": "Primeiro acesso concluído",
  "conta_google.vinculada": "Conta Google vinculada",
  "usuario.ano_alterado": "Ano do residente alterado",
  "perfil.atualizado": "Perfil atualizado pela própria pessoa",
  "perfil.atualizado_pela_coordenacao": "Perfil atualizado pela coordenação",
  "residencia.virada_ano": "Virada do ano da residência",
  "retencao.aplicada": "Dados com mais de 10 anos excluídos (retenção)",
};

/** Rótulo e área de uma ação. Ação desconhecida vira texto legível a partir do código. */
export function descreverAcao(acao: string): { rotulo: string; area: AreaAuditoria } {
  const prefixo = acao.split(".")[0];
  const area = AREA_POR_PREFIXO[prefixo] ?? "OUTRAS";
  const rotulo =
    ROTULOS[acao] ??
    acao
      .replace(/[._]+/g, " ")
      .trim()
      .replace(/^./, (c) => c.toUpperCase());
  return { rotulo, area };
}

const TIPO_DIA: Record<string, string> = {
  SATURDAY: "Plantão no sábado",
  SUNDAY: "Plantão no domingo",
  HOLIDAY: "Plantão em feriado",
  NIGHT_SHIFT: "Plantão noturno",
};
const dias = (n: unknown) => (Number(n) === 1 ? "1 dia" : `${Number(n)} dias`);

/**
 * Uma linha com o que o resumo guardou, quando ajuda a entender a ação. Só valores simples
 * (números, textos curtos, listas curtas); nunca identificadores longos.
 */
export function detalharResumo(acao: string, resumo: unknown): string | null {
  if (!resumo || typeof resumo !== "object" || Array.isArray(resumo)) return null;
  const r = resumo as Record<string, unknown>;
  if (acao === "regra_folga.editada" && r.ano && r.tipoDia) {
    const tipo = TIPO_DIA[String(r.tipoDia)] ?? String(r.tipoDia);
    return `${r.ano} · ${tipo}: ${r.antes !== undefined ? `${dias(r.antes)} → ${dias(r.dias)}` : dias(r.dias)}`;
  }
  if (acao === "folgas.recalculadas" && r.atribuicoes !== undefined) return `${r.atribuicoes} plantões de hoje em diante`;
  if (acao === "regra_folga.confirmada" && r.regras !== undefined) return `${r.regras} regra(s)`;

  const partes: string[] = [];
  const usadas = new Set<string>();
  // Período: "Avaliação · 2º quadrimestre de 2025/2026" ou "Feedback · 1º semestre de 2026/2027".
  if (typeof r.ano === "number" && typeof r.numero === "number") {
    const tipo = r.tipo === "EVALUATION" ? "Avaliação" : r.tipo === "FEEDBACK" ? "Feedback" : null;
    const periodo = r.tipo === "FEEDBACK" ? "semestre" : "quadrimestre";
    partes.push(`${tipo ? `${tipo} · ` : ""}${r.numero}º ${periodo} de ${r.ano}/${r.ano + 1}`);
    ["ano", "numero", "tipo"].forEach((k) => usadas.add(k));
  }
  for (const [k, v] of Object.entries(r)) {
    if (usadas.has(k) || partes.length >= 4) continue;
    const rotulo = ROTULO_CAMPO[k] ?? k.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase();
    if (typeof v === "number") partes.push(`${rotulo}: ${v}`);
    else if (typeof v === "boolean") partes.push(`${rotulo}: ${v ? "sim" : "não"}`);
    else if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) partes.push(`${rotulo}: ${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}`);
    else if (typeof v === "string" && v.length <= 30 && !pareceIdentificador(v)) partes.push(`${rotulo}: ${VALOR[v] ?? v}`);
    else if (Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string" && x.length <= 20 && !pareceIdentificador(x))) {
      partes.push(`${rotulo}: ${v.map((x) => VALOR[x as string] ?? x).join(", ")}`);
    } else if (Array.isArray(v)) partes.push(`${rotulo}: ${v.length}`);
  }
  return partes.length ? partes.join(" · ") : null;
}

/** cuid, uuid ou parecidos: não aparecem no detalhe. */
function pareceIdentificador(v: string): boolean {
  return /^c[a-z0-9]{20,}$/.test(v) || /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(v) || /^[A-Za-z0-9_-]{24,}$/.test(v);
}

const ROTULO_CAMPO: Record<string, string> = {
  liberacao: "feito por residente liberado",
  justificada: "justificado",
  minutos: "minutos de atraso",
  prazo: "prazo",
  respostas: "respostas",
  residentes: "residentes",
  comRecuperacao: "com recuperação",
  copiadas: "médias copiadas",
  praticaDaAvaliacao: "Prática pela Avaliação",
  praticasMantidas: "Práticas já lançadas mantidas",
  notasPraticasApagadas: "notas Práticas apagadas",
  ajustes: "ajustes",
  cobertura: "mínimo por dia",
  usos: "usado em",
  tipo: "tipo",
  data: "data",
  mes: "mês",
  dias: "dias",
  versao: "versão",
  notasEticasApagadas: "notas Ético-profissional apagadas",
  soGoogle: "só com Google (senha temporária anulada)",
  campos: "campos",
  de: "de",
  para: "para",
  R1paraR2: "R1 → R2",
  R2paraR3: "R2 → R3",
  R3concluiu: "R3 concluíram",
};

const VALOR: Record<string, string> = {
  ABSENCE: "falta",
  LATENESS: "atraso",
  google: "só Google",
  senha: "e-mail e senha",
  INTERNAL: "interno",
  EXTERNAL: "externo",
  DAILY: "escala diária",
  ROTATION: "estágio",
  SHIFT: "plantão",
  EVALUATION: "Avaliação",
  FEEDBACK: "Feedback",
  COORDINATOR: "coordenação",
  PRECEPTOR: "preceptor",
  RESIDENT: "residente",
  GRADUATE: "egresso",
  EGRESSO: "egresso",
};
