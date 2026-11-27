import "server-only";
import { db } from "@/lib/db";
import {
  ROTULO_ETAPA,
  ROTULO_TIPO_ESTUDO,
  etapaAtrasada,
  faseDoProjeto,
  projetoAtrasado,
  situacaoDoResidente,
  type Fase,
  type SituacaoResidente,
  type TipoEstudo,
} from "@/lib/cientifico/regras";
import { proximaDataDo } from "@/lib/cientifico/consultas";
import { formatarDiaCalendario } from "@/lib/datas";

export type LinhaOrientador = { nome: string; ativos: number; atrasados: number; trabalhos: string[] };
export type LinhaPendencia = { residente: string; ano: string; itens: string[] };
export type LinhaProducao = {
  tipo: "Congresso" | "Publicação";
  titulo: string;
  local: string;
  situacao: string;
  data: string;
  trabalho: string;
  responsavel: string;
};

export type LinhaResidente = {
  nome: string;
  ano: "R1" | "R2" | "R3";
  ativos: number;
  papeis: string[];
  situacao: SituacaoResidente;
  /** Dias até a próxima data a cumprir, quando a situação é "prazo perto". */
  diasProximo: number | null;
};

export type Relatorio = {
  ano: number;
  resumo: { ativos: number; atrasados: number; encerrados: number; producoes: number; semTrabalho: number };
  porFase: Record<Fase, number>;
  porTipo: { tipo: string; quantidade: number }[];
  residentes: LinhaResidente[];
  /** Produções por mês do ano (12 posições). */
  producoesPorMes: number[];
  ativosPorAno: { ano: string; quantidade: number }[];
  porOrientador: LinhaOrientador[];
  pendencias: LinhaPendencia[];
  producoes: LinhaProducao[];
};

const SITUACAO_PRODUCAO = {
  SUBMITTED: "Submetido",
  ACCEPTED: "Aceito",
  PRESENTED: "Apresentado",
  PUBLISHED: "Publicado",
  REJECTED: "Recusado",
} as const;

/** Relatório da COREME: trabalhos ativos, pendências por residente e orientador, e produção do ano. */
export async function montarRelatorio(ano: number, hoje: Date): Promise<Relatorio> {
  const inicio = new Date(`${ano}-01-01T00:00:00Z`);
  const fim = new Date(`${ano}-12-31T23:59:59Z`);

  const [projetos, producoes, todos, residentesDb] = await Promise.all([
    db.project.findMany({
      where: { situation: "ACTIVE" },
      select: {
        title: true,
        studyType: true,
        dueDate: true,
        currentStage: true,
        situation: true,
        steps: { select: { stage: true, state: true, plannedDate: true, doneDate: true } },
        members: {
          where: { role: { in: ["LEAD", "ADVISOR"] } },
          select: { role: true, user: { select: { name: true, residentProfile: { select: { year: true } } } } },
        },
      },
    }),
    db.projectProduction.findMany({
      where: { OR: [{ date: { gte: inicio, lte: fim } }, { date: null, createdAt: { gte: inicio, lte: fim } }] },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
      select: {
        kind: true,
        title: true,
        venue: true,
        status: true,
        date: true,
        createdAt: true,
        project: {
          select: { title: true, members: { where: { role: "LEAD" }, select: { user: { select: { name: true } } } } },
        },
      },
    }),
    // Todos os trabalhos (qualquer situação), para fases, tipos e a situação de cada residente.
    db.project.findMany({
      select: {
        studyType: true,
        studyTypeOther: true,
        dueDate: true,
        currentStage: true,
        situation: true,
        steps: { select: { stage: true, state: true, plannedDate: true, doneDate: true } },
        members: { select: { userId: true, role: true } },
      },
    }),
    db.residentProfile.findMany({
      where: { user: { active: true } },
      select: { userId: true, year: true, user: { select: { name: true } } },
      orderBy: { user: { name: "asc" } },
    }),
  ]);

  const ativosLista = projetos.filter((p) => p.currentStage !== "CLOSED");
  const encerrados = projetos.length - ativosLista.length;

  const porAno = new Map<string, number>();
  const orientadores = new Map<string, LinhaOrientador>();
  const pendencias = new Map<string, LinhaPendencia>();
  let atrasados = 0;

  for (const p of ativosLista) {
    const lead = p.members.find((m) => m.role === "LEAD")?.user;
    const advisor = p.members.find((m) => m.role === "ADVISOR")?.user;
    const anoResidente = lead?.residentProfile?.year ?? "—";
    porAno.set(anoResidente, (porAno.get(anoResidente) ?? 0) + 1);

    const motivos: string[] = [];
    if (projetoAtrasado(p, p.steps, hoje) && p.dueDate) {
      motivos.push(`${p.title}: prazo do trabalho vencido em ${formatarDiaCalendario(p.dueDate)}`);
    }
    for (const s of p.steps) {
      if (etapaAtrasada(s, hoje) && s.plannedDate) {
        motivos.push(`${p.title}: etapa "${ROTULO_ETAPA[s.stage]}" prevista para ${formatarDiaCalendario(s.plannedDate)}`);
      }
    }
    const atrasado = motivos.length > 0;
    if (atrasado) atrasados++;

    const chaveOri = advisor?.name ?? "Sem orientador";
    const linhaOri = orientadores.get(chaveOri) ?? { nome: chaveOri, ativos: 0, atrasados: 0, trabalhos: [] };
    linhaOri.ativos++;
    if (atrasado) linhaOri.atrasados++;
    linhaOri.trabalhos.push(`${p.title} (${ROTULO_TIPO_ESTUDO[p.studyType as TipoEstudo]})`);
    orientadores.set(chaveOri, linhaOri);

    if (atrasado) {
      const chaveRes = lead?.name ?? "Sem responsável";
      const linhaRes = pendencias.get(chaveRes) ?? { residente: chaveRes, ano: anoResidente, itens: [] };
      linhaRes.itens.push(...motivos);
      pendencias.set(chaveRes, linhaRes);
    }
  }

  const linhasProducao: LinhaProducao[] = producoes.map((p) => ({
    tipo: p.kind === "CONGRESS" ? "Congresso" : "Publicação",
    titulo: p.title,
    local: p.venue,
    situacao: SITUACAO_PRODUCAO[p.status],
    data: formatarDiaCalendario(p.date ?? p.createdAt),
    trabalho: p.project.title,
    responsavel: p.project.members[0]?.user.name ?? "—",
  }));

  // Fases e tipos de estudo (todos os trabalhos).
  const porFase: Record<Fase, number> = { PROJETO: 0, EXECUCAO: 0, PUBLICACAO: 0, ENCERRADO: 0 };
  const porTipo = new Map<string, number>();
  for (const p of todos) {
    porFase[faseDoProjeto(p.currentStage, p.situation)]++;
    const tipo = p.studyType === "OTHER" && p.studyTypeOther ? p.studyTypeOther : ROTULO_TIPO_ESTUDO[p.studyType as TipoEstudo];
    porTipo.set(tipo, (porTipo.get(tipo) ?? 0) + 1);
  }

  // Situação de cada residente, pelos trabalhos em que participa (qualquer papel).
  const PAPEL = { LEAD: "Responsável", COLLABORATOR: "Colaborador", ADVISOR: "Orientador" } as const;
  const residentes: LinhaResidente[] = residentesDb.map((r) => {
    const deles = todos
      .filter((p) => p.situation !== "CANCELLED" && p.members.some((m) => m.userId === r.userId))
      .map((p) => {
        const encerrado = p.situation !== "ACTIVE" || p.currentStage === "CLOSED";
        const atrasado = !encerrado && (projetoAtrasado(p, p.steps, hoje) || p.steps.some((s) => etapaAtrasada(s, hoje)));
        const { proximaData } = proximaDataDo(p, hoje);
        const dias = proximaData ? Math.round((proximaData.getTime() - hoje.getTime()) / 86_400_000) : null;
        const papel = p.members.find((m) => m.userId === r.userId)!.role;
        return { encerrado, atrasado, diasAteProximaData: dias, papel };
      });
    const situacao = situacaoDoResidente(deles);
    const ativos = deles.filter((d) => !d.encerrado);
    const proximos = ativos.map((d) => d.diasAteProximaData).filter((d): d is number => d !== null && d >= 0);
    return {
      nome: r.user.name,
      ano: r.year,
      ativos: ativos.length,
      papeis: [...new Set(ativos.map((d) => PAPEL[d.papel]))],
      situacao,
      diasProximo: situacao === "PRAZO_PERTO" && proximos.length ? Math.min(...proximos) : null,
    };
  });

  const producoesPorMes = Array.from({ length: 12 }, () => 0);
  for (const p of producoes) producoesPorMes[(p.date ?? p.createdAt).getUTCMonth()]++;

  const ordemAno = ["R1", "R2", "R3", "—"];
  return {
    ano,
    resumo: {
      ativos: ativosLista.length,
      atrasados,
      encerrados,
      producoes: linhasProducao.length,
      semTrabalho: residentes.filter((r) => r.situacao === "SEM_TRABALHO").length,
    },
    porFase,
    porTipo: [...porTipo].map(([tipo, quantidade]) => ({ tipo, quantidade })).sort((a, b) => b.quantidade - a.quantidade),
    residentes,
    producoesPorMes,
    ativosPorAno: ordemAno.filter((a) => porAno.has(a)).map((a) => ({ ano: a, quantidade: porAno.get(a) ?? 0 })),
    porOrientador: [...orientadores.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    pendencias: [...pendencias.values()].sort((a, b) => a.residente.localeCompare(b.residente, "pt-BR")),
    producoes: linhasProducao,
  };
}
