import "server-only";
import { db } from "@/lib/db";
import { nomeDoMes } from "@/lib/escala/descricao";
import { diaIso, paraDate } from "@/lib/escala/servico";
import type { DadosEscalaPdf } from "@/lib/escala/pdf";
import { intervaloCalendario, montarCalendario, type EntradaMinha, type PeriodoMinha } from "@/lib/escala/minha";
import { SEMANA_CURTA, ddmm } from "@/lib/datas";
import { ROTULO_TURNO_FOLGA } from "@/lib/escala/folga-turno";

const SEMANA = SEMANA_CURTA;

/**
 * Carrega a escala de UM residente para o calendário do mês. Só o que já foi publicado:
 * escalas diárias e plantões publicados, folgas aprovadas (as planejadas só quando o plantão de
 * origem foi publicado) e os períodos do quadro de rodízio.
 */
export async function carregarMinhaEscala(residenteId: string, mes: string, hoje: string): Promise<EntradaMinha> {
  const { inicio, fim } = intervaloCalendario(mes);
  const intervalo = { gte: paraDate(inicio), lte: paraDate(fim) };
  const [diarias, plantoes, folgas, periodos, feriados] = await Promise.all([
    db.dailyAssignment.findMany({
      where: { residentId: residenteId, status: "PUBLISHED", date: intervalo },
      select: { date: true, site: { select: { name: true } } },
      orderBy: { date: "asc" },
    }),
    db.shiftAssignment.findMany({
      where: { residentId: residenteId, status: "PUBLISHED", shift: { date: intervalo } },
      select: { shift: { select: { date: true, kind: true } } },
    }),
    db.leaveRequest.findMany({
      where: {
        residentId: residenteId,
        status: "APPROVED",
        startDate: { lte: intervalo.lte },
        endDate: { gte: intervalo.gte },
        OR: [{ shiftAssignmentId: null }, { shiftAssignment: { status: "PUBLISHED" } }],
      },
      select: { startDate: true, endDate: true, period: true },
    }),
    carregarPeriodos(residenteId, inicio, fim),
    db.holiday.findMany({ where: { date: intervalo }, select: { date: true, name: true } }),
  ]);
  return {
    mes,
    hoje,
    diarias: diarias.map((d) => ({ dia: diaIso(d.date), local: d.site.name })),
    plantoes: plantoes.map((p) => ({ dia: diaIso(p.shift.date), tipo: p.shift.kind })),
    folgas: folgas.map((f) => ({ inicio: diaIso(f.startDate), fim: diaIso(f.endDate), turno: f.period })),
    periodos,
    feriados: new Map(feriados.map((f) => [diaIso(f.date), f.name])),
  };
}

/** Estágios e férias do residente que tocam o intervalo. */
export async function carregarPeriodos(residenteId: string, inicio: string, fim: string): Promise<PeriodoMinha[]> {
  const periodos = await db.rotation.findMany({
    where: { residentId: residenteId, startDate: { lte: paraDate(fim) }, endDate: { gte: paraDate(inicio) } },
    orderBy: { startDate: "asc" },
    select: { id: true, type: true, startDate: true, endDate: true, site: { select: { name: true, kind: true } } },
  });
  return periodos.map((p) => ({
    id: p.id,
    rotulo: p.type === "VACATION" ? "Férias" : (p.site?.name ?? "Estágio"),
    tipo: p.type === "VACATION" ? "FERIAS" : (p.site?.kind ?? "INTERNAL"),
    inicio: diaIso(p.startDate),
    fim: diaIso(p.endDate),
  }));
}

export type FolgaLista = {
  id: string;
  inicio: string;
  fim: string;
  situacao: "PLANEJADA" | "APROVADA" | "EM_ANALISE";
  /** De onde veio: o plantão que gerou a folga planejada, ou o tipo e a data do pedido. */
  origem: string;
  /** Folga planejada que já tem um pedido de troca aguardando. */
  emTroca: boolean;
};

/** Próximas folgas (a partir de hoje) e pedidos aguardando decisão. */
export async function proximasFolgas(residenteId: string, hoje: string, limite = 5): Promise<FolgaLista[]> {
  const desde = paraDate(hoje);
  const [aprovadas, pendentes] = await Promise.all([
    db.leaveRequest.findMany({
      where: {
        residentId: residenteId,
        status: "APPROVED",
        endDate: { gte: desde },
        OR: [{ shiftAssignmentId: null }, { shiftAssignment: { status: "PUBLISHED" } }],
      },
      orderBy: { startDate: "asc" },
      take: limite,
      select: {
        id: true,
        startDate: true,
        endDate: true,
        origin: true,
        leaveType: true,
        shiftAssignment: { select: { shift: { select: { date: true, kind: true } } } },
      },
    }),
    db.leaveRequest.findMany({
      where: { residentId: residenteId, status: "PENDING", endDate: { gte: desde } },
      orderBy: { startDate: "asc" },
      take: limite,
      select: { id: true, startDate: true, endDate: true, replacesId: true, leaveType: true, createdAt: true },
    }),
  ]);
  const emTroca = new Set(pendentes.map((p) => p.replacesId).filter(Boolean));
  const fmtCriado = (d: Date) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" }).format(d);
  const lista: FolgaLista[] = [
    ...aprovadas.map((f) => {
      const turno = f.shiftAssignment?.shift;
      const origem = turno
        ? `${turno.kind === "NIGHT" ? "Pelo noturno" : "Pela rotina"} de ${SEMANA[turno.date.getUTCDay()]} ${ddmm(diaIso(turno.date))}`
        : (f.leaveType ?? "Folga aprovada");
      return {
        id: f.id,
        inicio: diaIso(f.startDate),
        fim: diaIso(f.endDate),
        situacao: f.origin === "PLANNED" ? ("PLANEJADA" as const) : ("APROVADA" as const),
        origem,
        emTroca: emTroca.has(f.id),
      };
    }),
    ...pendentes.map((p) => ({
      id: p.id,
      inicio: diaIso(p.startDate),
      fim: diaIso(p.endDate),
      situacao: "EM_ANALISE" as const,
      origem: `${p.replacesId ? "Troca pedida" : (p.leaveType ?? "Pedido")} em ${fmtCriado(p.createdAt)}`,
      emTroca: false,
    })),
  ];
  return lista.sort((a, b) => a.inicio.localeCompare(b.inicio)).slice(0, limite);
}

/** Folga do dia no PDF individual: o dia inteiro entra nas duas colunas; meio turno, só na sua. */
function folgaPdf(detalhe: string | undefined, temFolga: boolean): { manha: string[]; tarde: string[] } {
  if (!temFolga) return { manha: [], tarde: [] };
  return {
    manha: detalhe === ROTULO_TURNO_FOLGA.AFTERNOON ? [] : ["Folga"],
    tarde: detalhe === ROTULO_TURNO_FOLGA.MORNING ? [] : ["Folga"],
  };
}

/** Dados do PDF individual: uma linha por dia do mês, com escala diária, plantões, folga e estágio. */
export function montarPdfIndividual(
  entrada: EntradaMinha,
  nome: string,
  ano: string,
  geradoEm: string,
): DadosEscalaPdf {
  const linhas = montarCalendario(entrada)
    .flat()
    .filter((d) => !d.foraDoMes)
    .map((d) => ({
      dia: ddmm(d.dia),
      semana: SEMANA[new Date(`${d.dia}T00:00:00Z`).getUTCDay()],
      feriado: d.feriado,
      naoUtil: d.naoUtil,
      folga: folgaPdf(d.eventos.find((e) => e.tipo === "folga")?.detalhe, d.eventos.some((e) => e.tipo === "folga")),
      celulas: [
        d.eventos.filter((e) => e.tipo === "diaria").map((e) => `${e.rotulo} (7h–19h)`),
        d.eventos
          .filter((e) => e.tipo === "diurno" || e.tipo === "noturno")
          .map((e) => `${e.rotulo} (${e.detalhe})`),
        d.periodo ? [d.periodo.rotulo + (d.periodo.tipo === "EXTERNAL" ? " (externo)" : "")] : [],
      ],
    }));
  const titulo = `Escala de ${nome} (${ano}) · ${nomeDoMes(entrada.mes)}`;
  return { titulo, colunas: ["Escala diária", "Rotina e noturno", "Estágio"], linhas, geradoEm, temRascunho: false };
}
