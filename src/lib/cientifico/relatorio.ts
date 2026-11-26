import "server-only";
import { db } from "@/lib/db";
import {
  ROTULO_ETAPA,
  ROTULO_TIPO_ESTUDO,
  etapaAtrasada,
  projetoAtrasado,
  type TipoEstudo,
} from "@/lib/cientifico/regras";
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

export type Relatorio = {
  ano: number;
  resumo: { ativos: number; atrasados: number; encerrados: number; producoes: number };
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

  const [projetos, producoes] = await Promise.all([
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

  const ordemAno = ["ME1", "ME2", "ME3", "—"];
  return {
    ano,
    resumo: { ativos: ativosLista.length, atrasados, encerrados, producoes: linhasProducao.length },
    ativosPorAno: ordemAno.filter((a) => porAno.has(a)).map((a) => ({ ano: a, quantidade: porAno.get(a) ?? 0 })),
    porOrientador: [...orientadores.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    pendencias: [...pendencias.values()].sort((a, b) => a.residente.localeCompare(b.residente, "pt-BR")),
    producoes: linhasProducao,
  };
}
