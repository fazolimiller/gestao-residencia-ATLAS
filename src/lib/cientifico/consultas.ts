import "server-only";
import { db } from "@/lib/db";
import {
  ETAPAS,
  etapaAtrasada,
  projetoAtrasado,
  type Etapa,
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
};

const incluirResumo = {
  members: { select: { userId: true, role: true, user: { select: { name: true } } } },
  steps: { select: { stage: true, state: true, plannedDate: true } },
} as const;

/** Lista de trabalhos para todos os usuários (todos veem todos). */
export async function listarProjetos(args: {
  usuarioId: string;
  filtro: FiltroTrabalhos;
  busca?: string;
  hoje: Date;
}): Promise<ResumoProjeto[]> {
  const { usuarioId, filtro, hoje } = args;
  const busca = args.busca?.trim();
  const projetos = await db.project.findMany({
    where: {
      ...(busca ? { title: { contains: busca, mode: "insensitive" as const } } : {}),
      ...(filtro === "meus" ? { members: { some: { userId: usuarioId } } } : {}),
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
    };
  });

  if (filtro === "atrasados") return resumos.filter((r) => r.atrasado);
  if (filtro === "concluidos") return resumos.filter((r) => r.etapaAtual === "CLOSED" && r.situacao === "ACTIVE");
  return resumos;
}

export async function contagensDeTrabalhos(usuarioId: string, hoje: Date) {
  const [todos, meus, projetos] = await Promise.all([
    db.project.count(),
    db.project.count({ where: { members: { some: { userId: usuarioId } } } }),
    db.project.findMany({
      select: { situation: true, dueDate: true, currentStage: true, steps: { select: { state: true, plannedDate: true } } },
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
    select: { id: true, name: true, locked: true },
  });
  const atualId = pastaId ?? raizes[0]?.id;
  if (!atualId) return { raizes, atual: null as null, caminho: [] as { id: string; name: string }[], subpastas: [], documentos: [] };

  const atual = await db.folder.findFirst({ where: { id: atualId }, select: { id: true, name: true, locked: true, parentId: true } });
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
      select: { id: true, name: true, locked: true },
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
    select: { id: true, name: true, parentId: true, locked: true },
  });
}
