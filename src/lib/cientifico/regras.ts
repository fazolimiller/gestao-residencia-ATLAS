/**
 * Regras do módulo Científico. Funções puras (sem banco nem sessão), para testar e reaproveitar
 * no servidor e na interface. O controle real de acesso é sempre refeito no servidor.
 */
import { textoPrazo } from "@/lib/datas";
import type { Perfil } from "@/lib/rbac/permissoes";

// ---------------------------------------------------------------------------
// Etapas e situação
// ---------------------------------------------------------------------------

export const ETAPAS = [
  "PLANNING",
  "PROJECT_DRAFTING",
  "CEP_SUBMISSION",
  "AWAITING_APPROVAL",
  "DATA_COLLECTION",
  "STATISTICAL_ANALYSIS",
  "WRITING",
  "SUBMITTED",
  "UNDER_REVIEW",
  "PUBLISHED",
  "CLOSED",
] as const;
export type Etapa = (typeof ETAPAS)[number];

export const ROTULO_ETAPA: Record<Etapa, string> = {
  PLANNING: "Planejamento",
  PROJECT_DRAFTING: "Elaboração do projeto",
  CEP_SUBMISSION: "Submissão ao CEP",
  AWAITING_APPROVAL: "Aguardando aprovação",
  DATA_COLLECTION: "Coleta de dados",
  STATISTICAL_ANALYSIS: "Análise estatística",
  WRITING: "Redação",
  SUBMITTED: "Submetido",
  UNDER_REVIEW: "Em revisão",
  PUBLISHED: "Publicado",
  CLOSED: "Encerrado",
};

export type EstadoEtapa = "PENDING" | "IN_PROGRESS" | "DONE" | "SKIPPED";
export const ESTADOS_ETAPA: readonly EstadoEtapa[] = ["PENDING", "IN_PROGRESS", "DONE", "SKIPPED"];

export const ROTULO_ESTADO: Record<EstadoEtapa, string> = {
  PENDING: "Pendente",
  IN_PROGRESS: "Em andamento",
  DONE: "Concluída",
  SKIPPED: "Não se aplica",
};

export type SituacaoProjeto = "ACTIVE" | "SUSPENDED" | "CANCELLED";
export const ROTULO_SITUACAO: Record<SituacaoProjeto, string> = {
  ACTIVE: "Ativo",
  SUSPENDED: "Suspenso",
  CANCELLED: "Cancelado",
};

export const TIPOS_ESTUDO = [
  "CASE_REPORT",
  "CASE_SERIES",
  "RETROSPECTIVE_OBSERVATIONAL",
  "PROSPECTIVE_OBSERVATIONAL",
  "CLINICAL_TRIAL",
  "META_ANALYSIS",
  "OTHER",
] as const;
export type TipoEstudo = (typeof TIPOS_ESTUDO)[number];

export const ROTULO_TIPO_ESTUDO: Record<TipoEstudo, string> = {
  CASE_REPORT: "Relato de caso",
  CASE_SERIES: "Série de casos",
  RETROSPECTIVE_OBSERVATIONAL: "Observacional retrospectivo",
  PROSPECTIVE_OBSERVATIONAL: "Observacional prospectivo",
  CLINICAL_TRIAL: "Ensaio clínico",
  META_ANALYSIS: "Metanálise",
  OTHER: "Outro",
};

export type PassoDaLinha = {
  stage: Etapa;
  state: EstadoEtapa;
  plannedDate: Date | null;
  doneDate: Date | null;
};

/** As 11 etapas de um projeto novo: a primeira em andamento e as demais pendentes. */
export function etapasIniciais(): { stage: Etapa; state: EstadoEtapa }[] {
  return ETAPAS.map((stage, i) => ({ stage, state: i === 0 ? "IN_PROGRESS" : "PENDING" }));
}

/** Etapa atual: a primeira em andamento; senão a primeira pendente; se não sobrar nenhuma, "Encerrado". */
export function etapaAtual(passos: readonly Pick<PassoDaLinha, "stage" | "state">[]): Etapa {
  const ordenados = [...passos].sort((a, b) => ETAPAS.indexOf(a.stage) - ETAPAS.indexOf(b.stage));
  return (
    ordenados.find((p) => p.state === "IN_PROGRESS")?.stage ??
    ordenados.find((p) => p.state === "PENDING")?.stage ??
    "CLOSED"
  );
}

/**
 * Aplica a mudança de estado de UMA etapa e devolve a lista completa já coerente:
 * - concluir grava a data de conclusão de hoje (se ainda não houver);
 * - só uma etapa fica "em andamento"; se nenhuma ficar, a primeira pendente assume.
 */
export function aplicarMudancaDeEtapa(
  passos: readonly PassoDaLinha[],
  etapa: Etapa,
  novo: EstadoEtapa,
  hoje: Date,
): PassoDaLinha[] {
  const lista = passos.map((p) => ({ ...p }));
  const alvo = lista.find((p) => p.stage === etapa);
  if (!alvo) return lista;

  alvo.state = novo;
  if (novo === "DONE") alvo.doneDate = alvo.doneDate ?? hoje;
  else alvo.doneDate = null;

  if (novo === "IN_PROGRESS") {
    for (const p of lista) if (p !== alvo && p.state === "IN_PROGRESS") p.state = "PENDING";
  } else if (!lista.some((p) => p.state === "IN_PROGRESS")) {
    const proxima = [...lista]
      .sort((a, b) => ETAPAS.indexOf(a.stage) - ETAPAS.indexOf(b.stage))
      .find((p) => p.state === "PENDING");
    if (proxima) proxima.state = "IN_PROGRESS";
  }
  return lista;
}

/** Etapa atrasada: data prevista já passou e a etapa não foi concluída nem dispensada. */
export function etapaAtrasada(p: Pick<PassoDaLinha, "state" | "plannedDate">, hoje: Date): boolean {
  return p.plannedDate !== null && p.plannedDate < hoje && p.state !== "DONE" && p.state !== "SKIPPED";
}

/**
 * Projeto atrasado: ativo, com prazo vencido e ainda sem todas as etapas resolvidas.
 * O aviso some quando alguma etapa é concluída depois do vencimento (o trabalho andou); ele só
 * volta se o prazo for alterado para uma nova data que também vença sem etapa concluída depois dela.
 */
export function projetoAtrasado(
  p: { situation: SituacaoProjeto; dueDate: Date | null },
  passos: readonly Pick<PassoDaLinha, "state" | "doneDate">[],
  hoje: Date,
): boolean {
  if (p.situation !== "ACTIVE" || p.dueDate === null || p.dueDate >= hoje) return false;
  const prazo = p.dueDate;
  if (passos.some((s) => s.state === "DONE" && s.doneDate !== null && s.doneDate > prazo)) return false;
  return passos.some((s) => s.state !== "DONE" && s.state !== "SKIPPED");
}

// ---------------------------------------------------------------------------
// Pendências (avisos de atraso): calculadas ao abrir o sistema; somem quando a pendência é resolvida
// ---------------------------------------------------------------------------

export type ProjetoParaPendencia = {
  id: string;
  title: string;
  situation: SituacaoProjeto;
  dueDate: Date | null;
  members: { userId: string; role: PapelNoProjeto }[];
  steps: Pick<PassoDaLinha, "stage" | "state" | "plannedDate" | "doneDate">[];
};

export type Pendencia = {
  projetoId: string;
  titulo: string;
  tipo: "PROJETO" | "ETAPA";
  etapa?: Etapa;
  dataPrevista: Date;
};

/**
 * Prazos vencidos que o usuário vê (no Início e no sino): todos os participantes do trabalho
 * (responsável, orientador e colaboradores) e a coordenação, que vê os de todos os trabalhos.
 */
export function pendenciasDoUsuario(
  usuario: { id: string; perfil: Perfil },
  projetos: readonly ProjetoParaPendencia[],
  hoje: Date,
): Pendencia[] {
  const saida: Pendencia[] = [];
  for (const proj of projetos) {
    if (proj.situation !== "ACTIVE") continue;
    const participa = proj.members.some((m) => m.userId === usuario.id);
    if (!participa && usuario.perfil !== "COORDINATOR") continue;

    if (projetoAtrasado(proj, proj.steps, hoje) && proj.dueDate) {
      saida.push({ projetoId: proj.id, titulo: proj.title, tipo: "PROJETO", dataPrevista: proj.dueDate });
    }
    for (const passo of proj.steps) {
      if (etapaAtrasada(passo, hoje) && passo.plannedDate) {
        saida.push({
          projetoId: proj.id,
          titulo: proj.title,
          tipo: "ETAPA",
          etapa: passo.stage,
          dataPrevista: passo.plannedDate,
        });
      }
    }
  }
  return saida.sort((a, b) => a.dataPrevista.getTime() - b.dataPrevista.getTime());
}

/** Antecedência do aviso de prazo próximo, em dias (prazo de hoje até hoje + este valor). */
export const DIAS_AVISO_PRAZO_PROXIMO = 30;

export type PrazoProximo = Pendencia & { diasRestantes: number };

/**
 * Prazos que vencem nos próximos dias (do trabalho e das etapas não resolvidas), só para residentes,
 * nos trabalhos ativos de que participam. Aparecem no painel de Avisos do Início.
 */
export function prazosProximosDoResidente(
  usuario: { id: string; perfil: Perfil },
  projetos: readonly ProjetoParaPendencia[],
  hoje: Date,
  dias = DIAS_AVISO_PRAZO_PROXIMO,
): PrazoProximo[] {
  if (usuario.perfil !== "RESIDENT") return [];
  const DIA = 86_400_000;
  const restantes = (d: Date | null) => (d === null ? -1 : Math.round((d.getTime() - hoje.getTime()) / DIA));
  const noPrazo = (d: Date | null) => restantes(d) >= 0 && restantes(d) <= dias;
  const resolvida = (s: Pick<PassoDaLinha, "state">) => s.state === "DONE" || s.state === "SKIPPED";

  const saida: PrazoProximo[] = [];
  for (const proj of projetos) {
    if (proj.situation !== "ACTIVE" || !proj.members.some((m) => m.userId === usuario.id)) continue;
    if (proj.dueDate && noPrazo(proj.dueDate) && proj.steps.some((s) => !resolvida(s))) {
      saida.push({ projetoId: proj.id, titulo: proj.title, tipo: "PROJETO", dataPrevista: proj.dueDate, diasRestantes: restantes(proj.dueDate) });
    }
    for (const passo of proj.steps) {
      if (passo.plannedDate && noPrazo(passo.plannedDate) && !resolvida(passo)) {
        saida.push({
          projetoId: proj.id,
          titulo: proj.title,
          tipo: "ETAPA",
          etapa: passo.stage,
          dataPrevista: passo.plannedDate,
          diasRestantes: restantes(passo.plannedDate),
        });
      }
    }
  }
  return saida.sort((a, b) => a.dataPrevista.getTime() - b.dataPrevista.getTime());
}

// ---------------------------------------------------------------------------
// Equipe do projeto
// ---------------------------------------------------------------------------

export type PapelNoProjeto = "LEAD" | "ADVISOR" | "COLLABORATOR";

export type PessoaDaEquipe = { id: string; perfil: Perfil };

export type EscolhaDeEquipe = {
  criador: PessoaDaEquipe;
  /** Responsável escolhido (ignorado quando o criador é residente: ele mesmo é o responsável). */
  responsavelId?: string;
  /** Orientador escolhido (só vale para a coordenação; o preceptor que cria é o orientador). */
  orientadorId?: string;
  /** Só vale para a coordenação. */
  colaboradorIds: readonly string[];
};

export type EquipeResolvida = { leadId: string; advisorId?: string; collaboratorIds: string[] };

/**
 * Resolve e valida a equipe de um projeto novo.
 * - Residente cria: ele é o responsável e autor; o trabalho nasce sem orientador e sem colaboradores.
 * - Preceptor cria: ele é o orientador e escolhe o residente responsável; sem colaboradores.
 * - Coordenador cria: escolhe o residente responsável, o orientador (por padrão, ele mesmo) e os colaboradores.
 * Quem não é coordenador não inclui orientador nem outros participantes: isso fica com a coordenação.
 */
export function resolverEquipe(
  escolha: EscolhaDeEquipe,
  pessoas: ReadonlyMap<string, PessoaDaEquipe>,
): { ok: true; equipe: EquipeResolvida } | { ok: false; erro: string } {
  const { criador } = escolha;
  let leadId: string | undefined;
  let advisorId: string | undefined;
  let colaboradorIds: readonly string[] = [];

  if (criador.perfil === "RESIDENT") {
    leadId = criador.id;
  } else if (criador.perfil === "PRECEPTOR") {
    advisorId = criador.id;
    leadId = escolha.responsavelId;
  } else {
    leadId = escolha.responsavelId;
    advisorId = escolha.orientadorId || criador.id;
    colaboradorIds = escolha.colaboradorIds;
  }

  if (!leadId) return { ok: false, erro: "Escolha o residente responsável." };
  return validarEquipe(leadId, advisorId, colaboradorIds, pessoas);
}

/** Confere perfis e duplicidades de uma equipe já definida (também usada ao editar a equipe). */
export function validarEquipe(
  leadId: string,
  advisorId: string | undefined,
  colaboradorIds: readonly string[],
  pessoas: ReadonlyMap<string, PessoaDaEquipe>,
): { ok: true; equipe: EquipeResolvida } | { ok: false; erro: string } {
  const lead = pessoas.get(leadId);
  if (!lead || lead.perfil !== "RESIDENT") return { ok: false, erro: "O responsável precisa ser um residente ativo." };
  if (advisorId) {
    const advisor = pessoas.get(advisorId);
    if (!advisor || advisor.perfil === "RESIDENT") {
      return { ok: false, erro: "O orientador precisa ser um preceptor ou coordenador ativo." };
    }
  }

  const colaboradores = [...new Set(colaboradorIds)].filter((id) => id !== leadId && id !== advisorId);
  for (const id of colaboradores) {
    if (!pessoas.has(id)) return { ok: false, erro: "Um dos colaboradores escolhidos não foi encontrado." };
  }
  return { ok: true, equipe: { leadId, advisorId, collaboratorIds: colaboradores } };
}

// ---------------------------------------------------------------------------
// Permissões dependentes de contexto
// ---------------------------------------------------------------------------

/** Edita dados, CEP, produções e arquivos do projeto: participantes (qualquer papel) e coordenação. */
export function podeEditarProjeto(perfil: Perfil, papel: PapelNoProjeto | null): boolean {
  if (perfil === "GRADUATE") return false; // egresso: só consulta os próprios trabalhos
  return perfil === "COORDINATOR" || papel !== null;
}

/**
 * Conduz as etapas e os prazos: concluir, avançar ou reabrir etapas, definir a data prevista das etapas
 * e o prazo do trabalho. Só a coordenação e o orientador do trabalho.
 */
export function podeConduzirEtapas(perfil: Perfil, papel: PapelNoProjeto | null): boolean {
  if (perfil === "GRADUATE") return false;
  return perfil === "COORDINATOR" || papel === "ADVISOR";
}

/** Muda responsável, orientador e demais participantes: só a coordenação. */
export function podeGerenciarEquipe(perfil: Perfil): boolean {
  return perfil === "COORDINATOR";
}

export type ContextoDocumento = { area: "PROJECT" | "LIBRARY" };

/** Quem pode apagar um documento. Biblioteca: a coordenação apaga qualquer um; o preceptor, só os que enviou. */
export function podeApagarDocumento(args: {
  perfil: Perfil;
  usuarioId: string;
  donoId: string;
  contexto: ContextoDocumento;
  papelNoProjeto: PapelNoProjeto | null;
}): boolean {
  const { perfil, usuarioId, donoId, contexto, papelNoProjeto } = args;
  if (perfil === "GRADUATE") return false;
  if (perfil === "COORDINATOR") return true;
  if (contexto.area === "PROJECT") return papelNoProjeto !== null;
  return perfil === "PRECEPTOR" && donoId === usuarioId;
}

/** Quem pode substituir o arquivo ou editar os dados de um documento. */
export function podeEditarDocumento(args: {
  perfil: Perfil;
  contexto: ContextoDocumento;
  papelNoProjeto: PapelNoProjeto | null;
}): boolean {
  const { perfil, contexto, papelNoProjeto } = args;
  if (perfil === "GRADUATE") return false;
  if (perfil === "COORDINATOR") return true;
  return contexto.area === "PROJECT" && papelNoProjeto !== null;
}

/** Quem pode enviar um documento novo para o contexto. */
export function podeEnviarDocumento(args: {
  perfil: Perfil;
  contexto: ContextoDocumento;
  papelNoProjeto: PapelNoProjeto | null;
}): boolean {
  const { perfil, contexto, papelNoProjeto } = args;
  if (perfil === "GRADUATE") return false;
  if (perfil === "COORDINATOR") return true;
  if (contexto.area === "PROJECT") return papelNoProjeto !== null;
  return perfil === "PRECEPTOR";
}

// ---------------------------------------------------------------------------
// Pastas
// ---------------------------------------------------------------------------

export const NIVEL_MAXIMO_PASTAS = 4;

export function nomeDePastaValido(nome: string): boolean {
  const n = nome.trim();
  return n.length >= 1 && n.length <= 80 && !/[\\/\u0000-\u001f]/.test(n);
}

// ---------------------------------------------------------------------------
// Apresentação da lista: fase do trabalho e prazo em linguagem simples
// ---------------------------------------------------------------------------

export type Fase = "PROJETO" | "EXECUCAO" | "PUBLICACAO" | "ENCERRADO";
export const ROTULO_FASE: Record<Fase, string> = {
  PROJETO: "Projeto",
  EXECUCAO: "Execução",
  PUBLICACAO: "Publicação",
  ENCERRADO: "Encerrados",
};
export const DESCRICAO_FASE: Record<Fase, string> = {
  PROJETO: "Do planejamento à aprovação do CEP",
  EXECUCAO: "Coleta, análise e redação",
  PUBLICACAO: "Submetido, em revisão ou publicado",
  ENCERRADO: "Encerrados, suspensos ou cancelados",
};

/** Em que fase o trabalho está, para o modo Quadro. Suspenso ou cancelado conta como encerrado. */
export function faseDoProjeto(etapa: Etapa, situacao: SituacaoProjeto): Fase {
  if (situacao !== "ACTIVE" || etapa === "CLOSED") return "ENCERRADO";
  const i = ETAPAS.indexOf(etapa);
  if (i <= ETAPAS.indexOf("AWAITING_APPROVAL")) return "PROJETO";
  if (i <= ETAPAS.indexOf("WRITING")) return "EXECUCAO";
  return "PUBLICACAO";
}

/**
 * Ordem da lista de Trabalhos: os em andamento primeiro e os encerrados (concluídos, suspensos ou
 * cancelados) por último. Dentro de cada grupo, mantém a ordem recebida (a mais recente primeiro).
 */
export function ordenarAtivosPrimeiro<T extends { fase: Fase }>(trabalhos: readonly T[]): T[] {
  return [...trabalhos.filter((t) => t.fase !== "ENCERRADO"), ...trabalhos.filter((t) => t.fase === "ENCERRADO")];
}

/** Dias de calendário entre duas datas (meia-noite UTC). Negativo se `data` já passou. */
function diasAte(data: Date, hoje: Date): number {
  return Math.round((data.getTime() - hoje.getTime()) / 86_400_000);
}

/**
 * Prazo em linguagem simples: "vence hoje", "vence em 12 dias" (30 dias ou menos: tom "perto"),
 * "em 4 meses", "venceu há 3 dias" (tom "vencido").
 */
export function prazoRelativo(data: Date, hoje: Date): { texto: string; tom: "normal" | "perto" | "vencido" } {
  const d = diasAte(data, hoje);
  if (d <= 30) return textoPrazo(d);
  const meses = Math.round(d / 30.4);
  return { texto: meses >= 12 ? `em ${Math.round(d / 365)} ano${d >= 548 ? "s" : ""}` : `em ${meses} meses`, tom: "normal" };
}

export type SituacaoResidente = "ATRASADO" | "PRAZO_PERTO" | "EM_DIA" | "CONCLUIDO" | "SEM_TRABALHO";
export const ROTULO_SITUACAO_RESIDENTE: Record<SituacaoResidente, string> = {
  ATRASADO: "Etapa atrasada",
  PRAZO_PERTO: "Prazo perto",
  EM_DIA: "Em dia",
  CONCLUIDO: "Concluído",
  SEM_TRABALHO: "Sem trabalho",
};

/**
 * Situação de um residente no relatório, a partir dos trabalhos em que participa: o pior caso vence
 * (atrasado > prazo em até 30 dias > em dia). Só trabalhos encerrados: concluído. Nenhum: sem trabalho.
 */
export function situacaoDoResidente(
  trabalhos: readonly { encerrado: boolean; atrasado: boolean; diasAteProximaData: number | null }[],
): SituacaoResidente {
  if (trabalhos.length === 0) return "SEM_TRABALHO";
  const ativos = trabalhos.filter((t) => !t.encerrado);
  if (ativos.length === 0) return "CONCLUIDO";
  if (ativos.some((t) => t.atrasado)) return "ATRASADO";
  if (ativos.some((t) => t.diasAteProximaData !== null && t.diasAteProximaData >= 0 && t.diasAteProximaData <= 30)) return "PRAZO_PERTO";
  return "EM_DIA";
}
