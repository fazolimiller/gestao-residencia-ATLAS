import "server-only";
import { db } from "@/lib/db";
import { paraDiaCalendario } from "@/lib/datas";
import {
  coberturaDiaria,
  diurnoEmDiaUtil,
  estagiosSobrepostos,
  externoEmPlantaoInterno,
  folgasPlanejadas,
  planoDeRecalculo,
  plantoesEmFerias,
  plantoesSobrepostos,
  type Alerta,
  type AtribuicaoDiaria,
  type Dia,
  type Periodo,
  type PlantaoAtribuido,
  type RegraFolga,
} from "@/lib/escala/regras";

export function diaIso(data: Date): Dia {
  return data.toISOString().slice(0, 10);
}

export function paraDate(dia: Dia): Date {
  const d = paraDiaCalendario(dia);
  if (!d) throw new Error(`Data inválida: ${dia}`);
  return d;
}

/** "aaaa-mm" válido ou o mês atual. */
export function normalizarMes(valor: unknown): string {
  if (typeof valor === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(valor)) return valor;
  return new Date().toISOString().slice(0, 7);
}

export function limitesDoMes(mes: string): { inicio: Dia; fim: Dia } {
  const [ano, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  return { inicio: `${mes}-01`, fim: `${mes}-${String(ultimo).padStart(2, "0")}` };
}

export function mesVizinho(mes: string, delta: number): string {
  const [ano, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(ano, m - 1 + delta, 1)).toISOString().slice(0, 7);
}

type PeriodoDb = {
  id: string;
  residentId: string;
  type: "STAGE" | "VACATION";
  startDate: Date;
  endDate: Date;
  site: { kind: "INTERNAL" | "EXTERNAL" } | null;
};

export function periodoParaRegra(p: PeriodoDb): Periodo {
  return {
    id: p.id,
    residenteId: p.residentId,
    tipo: p.type === "VACATION" ? "FERIAS" : "ESTAGIO",
    externo: p.site?.kind === "EXTERNAL",
    inicio: diaIso(p.startDate),
    fim: diaIso(p.endDate),
  };
}

/**
 * Todos os alertas do mês, para quem edita a escala. A coordenação vê tudo, inclusive rascunhos; o
 * residente liberado (`somentePublicado`) só o que já foi publicado, que é o que ele enxerga e edita.
 */
export async function calcularAlertasDoMes(mes: string, opcoes: { somentePublicado?: boolean } = {}): Promise<Alerta[]> {
  const { inicio, fim } = limitesDoMes(mes);
  const dIni = paraDate(inicio);
  const dFim = paraDate(fim);
  const publicado = opcoes.somentePublicado ? { status: "PUBLISHED" as const } : {};

  const [plantoesDb, periodosDb, feriadosDb, locaisDb, diariasDb] = await Promise.all([
    db.shift.findMany({
      where: { date: { gte: dIni, lte: dFim } },
      select: {
        id: true,
        date: true,
        kind: true,
        assignments: { where: publicado, select: { id: true, residentId: true } },
      },
    }),
    db.rotation.findMany({
      where: { startDate: { lte: dFim }, endDate: { gte: dIni } },
      select: {
        id: true,
        residentId: true,
        type: true,
        startDate: true,
        endDate: true,
        site: { select: { kind: true } },
      },
    }),
    db.holiday.findMany({ where: { date: { gte: dIni, lte: dFim } }, select: { date: true } }),
    db.site.findMany({
      where: { active: true, uses: { has: "DAILY" } },
      select: { id: true, name: true, dailyCoverage: true },
    }),
    db.dailyAssignment.findMany({
      where: { date: { gte: dIni, lte: dFim }, ...publicado },
      select: { id: true, date: true, siteId: true, residentId: true },
    }),
  ]);
  // Plantão sem ninguém visível (só rascunho, para o residente liberado) não conta.
  const plantoes = opcoes.somentePublicado ? plantoesDb.filter((p) => p.assignments.length > 0) : plantoesDb;

  const atribuidos: PlantaoAtribuido[] = plantoes.flatMap((p) =>
    p.assignments.map((a) => ({
      atribuicaoId: a.id,
      plantaoId: p.id,
      residenteId: a.residentId,
      data: diaIso(p.date),
      tipo: p.kind,
      // Os plantões acontecem no hospital da residência.
      localInterno: true,
    })),
  );
  const periodos = periodosDb.map(periodoParaRegra);
  const feriados = new Set(feriadosDb.map((f) => diaIso(f.date)));
  const diarias: AtribuicaoDiaria[] = diariasDb.map((d) => ({
    id: d.id,
    data: diaIso(d.date),
    localId: d.siteId,
    residenteId: d.residentId,
  }));

  return [
    ...diurnoEmDiaUtil(
      plantoes.map((p) => ({ id: p.id, data: diaIso(p.date), tipo: p.kind })),
      feriados,
    ),
    ...plantoesSobrepostos(atribuidos),
    ...plantoesEmFerias(atribuidos, periodos),
    ...externoEmPlantaoInterno(atribuidos, periodos),
    ...estagiosSobrepostos(periodos),
    ...coberturaDiaria({
      inicio,
      fim,
      locais: locaisDb.map((l) => ({ id: l.id, nome: l.name, exigidos: l.dailyCoverage })),
      atribuicoes: diarias,
      periodos,
      feriados,
    }),
  ];
}

export async function carregarRegrasFolga(): Promise<RegraFolga[]> {
  const regras = await db.leaveRule.findMany();
  return regras.map((r) => ({ ano: r.year, tipoDia: r.dayType, dias: r.offsetDays, ativa: r.active }));
}

/**
 * Geração automática de folgas planejadas (regras de folga). Desligada desde 01/12/2026: as folgas
 * são lançadas à mão na Escala do mês e a aba Regras de folga está fora do menu. Decisão definitiva
 * pendente em docs/PLANO.md §10. Com `false`, escalar alguém não cria nem apaga folga planejada.
 */
export const FOLGAS_PLANEJADAS_ATIVAS = false;

/** Regras e feriados para recalcular várias atribuições de uma vez (carregados uma só vez). */
export type ContextoFolgas = { regras: RegraFolga[]; feriados: ReadonlySet<Dia> };

/**
 * Recria as folgas planejadas de uma atribuição de plantão conforme as regras atuais, sem desfazer
 * decisões: folga trocada ou removida (cancelada) não volta, e folga com troca em análise é mantida
 * (ver planoDeRecalculo). Se a folga cair nas férias do residente, ela não é criada.
 */
export async function gerarFolgasPlanejadas(
  atribuicaoId: string,
  contexto?: ContextoFolgas,
): Promise<{ criadas: Dia[]; puladas: Dia[] }> {
  if (!FOLGAS_PLANEJADAS_ATIVAS) return { criadas: [], puladas: [] };
  const atribuicao = await db.shiftAssignment.findUnique({
    where: { id: atribuicaoId },
    select: {
      id: true,
      residentId: true,
      shift: { select: { date: true, kind: true } },
      resident: { select: { year: true } },
    },
  });
  if (!atribuicao) return { criadas: [], puladas: [] };

  const data = diaIso(atribuicao.shift.date);
  const [regras, feriados, existentes] = await Promise.all([
    contexto ? contexto.regras : carregarRegrasFolga(),
    contexto
      ? contexto.feriados
      : db.holiday
          .findUnique({ where: { date: atribuicao.shift.date }, select: { id: true } })
          .then((f) => new Set(f ? [data] : [])),
    db.leaveRequest.findMany({
      where: { shiftAssignmentId: atribuicaoId, origin: "PLANNED" },
      select: { id: true, startDate: true, status: true },
    }),
  ]);
  const emTroca = new Set(
    (
      await db.leaveRequest.findMany({
        where: { status: "PENDING", replacesId: { in: existentes.map((e) => e.id) } },
        select: { replacesId: true },
      })
    ).map((p) => p.replacesId),
  );

  const dias = folgasPlanejadas({ regras, ano: atribuicao.resident.year, data, tipo: atribuicao.shift.kind, feriados });
  const ferias = dias.length
    ? await db.rotation.findMany({
        where: {
          residentId: atribuicao.residentId,
          type: "VACATION",
          startDate: { lte: paraDate(dias[dias.length - 1]) },
          endDate: { gte: paraDate(dias[0]) },
        },
        select: { startDate: true, endDate: true },
      })
    : [];
  const emFerias = (dia: Dia) => ferias.some((f) => diaIso(f.startDate) <= dia && diaIso(f.endDate) >= dia);
  const puladas = dias.filter(emFerias);

  const plano = planoDeRecalculo(
    existentes.map((e) => ({ id: e.id, dia: diaIso(e.startDate), status: e.status, emTroca: emTroca.has(e.id) })),
    dias.filter((d) => !emFerias(d)),
  );

  await db.$transaction([
    db.leaveRequest.deleteMany({ where: { id: { in: plano.apagar } } }),
    ...plano.criar.map((dia) =>
      db.leaveRequest.create({
        data: {
          residentId: atribuicao.residentId,
          startDate: paraDate(dia),
          endDate: paraDate(dia),
          origin: "PLANNED",
          status: "APPROVED",
          leaveType: "Folga planejada",
          shiftAssignmentId: atribuicaoId,
        },
      }),
    ),
  ]);
  return { criadas: plano.criar, puladas };
}
