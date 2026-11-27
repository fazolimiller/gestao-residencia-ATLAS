import "server-only";
import { db } from "@/lib/db";
import { contarComSubpastas, descendentes } from "@/lib/cientifico/pastas";
import {
  ETAPAS,
  faseDoProjeto,
  type Fase,
  etapaAtrasada,
  projetoAtrasado,
  type Etapa,
  type PassoDaLinha,
  type SituacaoProjeto,
} from "@/lib/cientifico/regras";

export type FiltroTrabalhos = "todos" | "meus" | "atrasados" | "concluidos";

export type ResumoProjeto = {
  id: string;
  titulo: string;
  tipo: string;
  tipoOutro: string | null;
  situacao: SituacaoProjeto;
  etapaAtual: Etapa;
  prazo: Date | null;
  atrasado: boolean;
  responsavel: string | null;
  orientador: string | null;
  passos: { stage: Etapa; state: "PENDING" | "IN_PROGRESS" | "DONE" | "SKIPPED"; atrasada: boolean }[];
  euParticipo: boolean;
  /** Ano do responsável (R1, R2, R3), se for residente. */
  anoResponsavel: string | null;
  /** Posição da etapa atual (1 a 11). */
  etapaNumero: number;
  fase: Fase;
  /** Próxima data a cumprir: a data prevista mais próxima de uma etapa aberta, ou o prazo do trabalho. */
  proximaData: Date | null;
  /** Se a próxima data é de uma etapa (e qual) ou o prazo final do trabalho. */
  proximaDataEtapa: Etapa | null;
};

export type FiltrosExtras = { tipo?: string; orientadorId?: string };

const incluirResumo = {
  members: { select: { userId: true, role: true, user: { select: { name: true, residentProfile: { select: { year: true } } } } } },
  steps: { select: { stage: true, state: true, plannedDate: true, doneDate: true } },
} as const;

/** Lista de trabalhos para todos os usuários (todos veem todos). */
export async function listarProjetos(args: {
  usuarioId: string;
  filtro: FiltroTrabalhos;
  busca?: string;
  hoje: Date;
} & FiltrosExtras): Promise<ResumoProjeto[]> {
  const { usuarioId, filtro, hoje } = args;
  const busca = args.busca?.trim();
  const projetos = await db.project.findMany({
    where: {
      ...(busca ? { title: { contains: busca, mode: "insensitive" as const } } : {}),
      ...(args.tipo ? { studyType: args.tipo as never } : {}),
      AND: [
        ...(filtro === "meus" ? [{ members: { some: { userId: usuarioId } } }] : []),
        ...(args.orientadorId ? [{ members: { some: { userId: args.orientadorId, role: "ADVISOR" as const } } }] : []),
      ],
    },
    orderBy: [{ updatedAt: "desc" }],
    include: incluirResumo,
    take: 300,
  });

  const resumos = projetos.map<ResumoProjeto>((p) => {
    const passos = [...p.steps]
      .sort((a, b) => ETAPAS.indexOf(a.stage) - ETAPAS.indexOf(b.stage))
      .map((s) => ({ stage: s.stage, state: s.state, atrasada: etapaAtrasada(s, hoje) }));
    return {
      id: p.id,
      titulo: p.title,
      tipo: p.studyType,
      tipoOutro: p.studyTypeOther,
      situacao: p.situation,
      etapaAtual: p.currentStage,
      prazo: p.dueDate,
      atrasado: projetoAtrasado({ situation: p.situation, dueDate: p.dueDate }, p.steps, hoje) || passos.some((s) => s.atrasada && p.situation === "ACTIVE"),
      responsavel: p.members.find((m) => m.role === "LEAD")?.user.name ?? null,
      orientador: p.members.find((m) => m.role === "ADVISOR")?.user.name ?? null,
      passos,
      euParticipo: p.members.some((m) => m.userId === usuarioId),
      anoResponsavel: p.members.find((m) => m.role === "LEAD")?.user.residentProfile?.year ?? null,
      etapaNumero: ETAPAS.indexOf(p.currentStage) + 1,
      fase: faseDoProjeto(p.currentStage, p.situation),
      ...proximaDataDo(p, hoje),
    };
  });

  if (filtro === "atrasados") return resumos.filter((r) => r.atrasado);
  if (filtro === "concluidos") return resumos.filter((r) => r.etapaAtual === "CLOSED" && r.situacao === "ACTIVE");
  return resumos;
}

/** Próxima data a cumprir de um trabalho ativo: etapa aberta com data prevista mais próxima, ou o prazo final. */
export function proximaDataDo(p: {
  situation: SituacaoProjeto;
  dueDate: Date | null;
  steps: { stage: Etapa; state: string; plannedDate: Date | null; doneDate: Date | null }[];
}, hoje: Date): { proximaData: Date | null; proximaDataEtapa: Etapa | null } {
  if (p.situation !== "ACTIVE") return { proximaData: null, proximaDataEtapa: null };
  const abertas = p.steps
    .filter((s) => (s.state === "PENDING" || s.state === "IN_PROGRESS") && s.plannedDate)
    .sort((a, b) => a.plannedDate!.getTime() - b.plannedDate!.getTime());
  if (abertas[0]) return { proximaData: abertas[0].plannedDate, proximaDataEtapa: abertas[0].stage };
  // Prazo final vencido só conta se o trabalho estiver de fato atrasado (mesma regra de projetoAtrasado:
  // etapa concluída depois do prazo indica prazo renegociado).
  if (p.dueDate && p.dueDate < hoje && !projetoAtrasado(p, p.steps as PassoDaLinha[], hoje)) {
    return { proximaData: null, proximaDataEtapa: null };
  }
  return { proximaData: p.dueDate, proximaDataEtapa: null };
}

/** Números do topo da lista: em andamento, com atraso, prazos nos próximos 30 dias, concluídos no ano. */
export async function resumoDosTrabalhos(hoje: Date) {
  const projetos = await db.project.findMany({
    select: {
      situation: true,
      dueDate: true,
      currentStage: true,
      steps: { select: { stage: true, state: true, plannedDate: true, doneDate: true } },
    },
  });
  const ano = hoje.getUTCFullYear();
  let andamento = 0;
  let atrasados = 0;
  let proximos = 0;
  let concluidosAno = 0;
  for (const p of projetos) {
    const ativo = p.situation === "ACTIVE" && p.currentStage !== "CLOSED";
    if (ativo) andamento++;
    if (ativo && (projetoAtrasado(p, p.steps, hoje) || p.steps.some((s) => etapaAtrasada(s, hoje)))) atrasados++;
    const { proximaData } = proximaDataDo(p, hoje);
    if (ativo && proximaData) {
      const dias = Math.round((proximaData.getTime() - hoje.getTime()) / 86_400_000);
      if (dias >= 0 && dias <= 30) proximos++;
    }
    const fim = p.steps.find((s) => s.stage === "CLOSED")?.doneDate;
    if (p.currentStage === "CLOSED" && fim && fim.getUTCFullYear() === ano) concluidosAno++;
  }
  return { andamento, atrasados, proximos, concluidosAno };
}

/** Orientadores que aparecem em algum trabalho, para o filtro da lista. */
export async function orientadoresDosTrabalhos() {
  const membros = await db.projectMember.findMany({
    where: { role: "ADVISOR" },
    distinct: ["userId"],
    select: { userId: true, user: { select: { name: true } } },
    orderBy: { user: { name: "asc" } },
  });
  return membros.map((m) => ({ id: m.userId, nome: m.user.name }));
}

export async function contagensDeTrabalhos(usuarioId: string, hoje: Date) {
  const [todos, meus, projetos] = await Promise.all([
    db.project.count(),
    db.project.count({ where: { members: { some: { userId: usuarioId } } } }),
    db.project.findMany({
      select: { situation: true, dueDate: true, currentStage: true, steps: { select: { state: true, plannedDate: true, doneDate: true } } },
    }),
  ]);
  let atrasados = 0;
  let concluidos = 0;
  for (const p of projetos) {
    if (projetoAtrasado(p, p.steps, hoje) || (p.situation === "ACTIVE" && p.steps.some((s) => etapaAtrasada(s, hoje)))) atrasados++;
    if (p.currentStage === "CLOSED" && p.situation === "ACTIVE") concluidos++;
  }
  return { todos, meus, atrasados, concluidos };
}

export async function carregarProjeto(id: string) {
  return db.project.findUnique({
    where: { id },
    include: {
      members: { include: { user: { select: { id: true, name: true, role: true, residentProfile: { select: { year: true } } } } } },
      steps: true,
      ethics: true,
      productions: {
        orderBy: { createdAt: "desc" },
        include: { documents: { orderBy: { createdAt: "asc" }, include: { owner: { select: { name: true } } } } },
      },
      documents: {
        where: { productionId: null },
        orderBy: { updatedAt: "desc" },
        include: { owner: { select: { name: true } } },
      },
      updates: { orderBy: { createdAt: "desc" }, take: 40, include: { author: { select: { name: true } } } },
    },
  });
}

export type PessoaEscolha = { id: string; nome: string; perfil: "COORDINATOR" | "PRECEPTOR" | "RESIDENT"; ano: string | null };

/** Pessoas ativas para os seletores de equipe. */
export async function pessoasParaEscolha(): Promise<PessoaEscolha[]> {
  const usuarios = await db.user.findMany({
    where: { active: true },
    select: { id: true, name: true, role: true, residentProfile: { select: { year: true } } },
    orderBy: { name: "asc" },
  });
  return usuarios.map((u) => ({ id: u.id, nome: u.name, perfil: u.role, ano: u.residentProfile?.year ?? null }));
}

/** Pasta com o caminho até a raiz e o conteúdo, para a Biblioteca. */
export async function carregarPasta(pastaId: string | undefined) {
  const raizes = await db.folder.findMany({
    where: { parentId: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });
  const atualId = pastaId ?? raizes[0]?.id;
  if (!atualId) return { raizes, atual: null as null, caminho: [] as { id: string; name: string }[], subpastas: [], documentos: [] };

  const atual = await db.folder.findFirst({ where: { id: atualId }, select: { id: true, name: true, parentId: true } });
  if (!atual) return { raizes, atual: null as null, caminho: [], subpastas: [], documentos: [] };

  const caminho: { id: string; name: string }[] = [];
  let cursor: { id: string; name: string; parentId: string | null } | null = atual;
  for (let i = 0; cursor && i < 8; i++) {
    caminho.unshift({ id: cursor.id, name: cursor.name });
    cursor = cursor.parentId
      ? await db.folder.findUnique({ where: { id: cursor.parentId }, select: { id: true, name: true, parentId: true } })
      : null;
  }

  const [subpastas, documentos] = await Promise.all([
    db.folder.findMany({
      where: { parentId: atual.id },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
    db.document.findMany({
      where: { folderId: atual.id },
      orderBy: { updatedAt: "desc" },
      include: { owner: { select: { name: true } } },
    }),
  ]);
  return { raizes, atual, caminho, subpastas, documentos };
}

/** Árvore completa de pastas da área (para o menu lateral da Biblioteca). */
export async function arvoreDePastas() {
  return db.folder.findMany({
    where: {},
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, parentId: true },
  });
}

/**
 * Tudo o que a Biblioteca mostra: árvore com quantos arquivos há em cada pasta (somando as subpastas),
 * a pasta aberta, os documentos dela e, quando a pasta só tem subpastas (como Modelos), os mais recentes
 * dessas subpastas. Com `busca`, procura pelo título ou nome do arquivo em toda a Biblioteca.
 */
export async function dadosDaBiblioteca(pastaId: string | undefined, busca: string) {
  const [nos, porPasta, pasta] = await Promise.all([
    arvoreDePastas(),
    db.document.groupBy({ by: ["folderId"], where: { folderId: { not: null } }, _count: { _all: true }, _max: { updatedAt: true } }),
    carregarPasta(pastaId),
  ]);
  const diretos = new Map(porPasta.map((p) => [p.folderId!, p._count._all]));
  const contagens = contarComSubpastas(nos, diretos);
  const caminhoDe = (id: string | null) => {
    const partes: string[] = [];
    let cursor = nos.find((n) => n.id === id);
    for (let i = 0; cursor && i < 8; i++) {
      partes.unshift(cursor.name);
      cursor = nos.find((n) => n.id === cursor!.parentId);
    }
    return partes.join(" › ");
  };

  const incluir = { owner: { select: { name: true } } } as const;
  const termo = busca.trim();
  const [recentes, resultados] = await Promise.all([
    pasta.atual && pasta.documentos.length === 0 && pasta.subpastas.length > 0
      ? db.document.findMany({
          where: { folderId: { in: descendentes(nos, pasta.atual.id) } },
          orderBy: { updatedAt: "desc" },
          take: 8,
          include: incluir,
        })
      : Promise.resolve([]),
    termo
      ? db.document.findMany({
          where: {
            folderId: { not: null },
            OR: [{ title: { contains: termo, mode: "insensitive" } }, { fileName: { contains: termo, mode: "insensitive" } }],
          },
          orderBy: { updatedAt: "desc" },
          take: 50,
          include: incluir,
        })
      : Promise.resolve(null),
  ]);

  const subtree = pasta.atual ? [pasta.atual.id, ...descendentes(nos, pasta.atual.id)] : [];
  const ultima = porPasta
    .filter((p) => subtree.includes(p.folderId!))
    .map((p) => p._max.updatedAt)
    .filter((d): d is Date => !!d)
    .sort((a, b) => b.getTime() - a.getTime())[0];

  return {
    nos: nos.map((n) => ({ ...n, total: contagens.get(n.id) ?? 0 })),
    pasta,
    subpastas: pasta.subpastas.map((s) => ({ ...s, total: contagens.get(s.id) ?? 0 })),
    totalNaPasta: pasta.atual ? (contagens.get(pasta.atual.id) ?? 0) : 0,
    ultimaAtualizacao: ultima ?? null,
    recentes: recentes.map((d) => ({ doc: d, local: caminhoDe(d.folderId) })),
    resultados: resultados?.map((d) => ({ doc: d, local: caminhoDe(d.folderId) })) ?? null,
  };
}
