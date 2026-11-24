import "server-only";
import { db } from "@/lib/db";
import { paraDiaCalendario } from "@/lib/datas";
import {
  coberturaDiaria,
  diurnoEmDiaUtil,
  estagiosSobrepostos,
  externoEmPlantaoInterno,
  folgasPlanejadas,
  plantoesEmFerias,
  plantoesEmFolga,
  plantoesSobrepostos,
  type Alerta,
  type AtribuicaoDiaria,
  type Dia,
  type Folga,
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

/** Todos os alertas do mês (visível só à coordenação). */
export async function calcularAlertasDoMes(mes: string): Promise<Alerta[]> {
  const { inicio, fim } = limitesDoMes(mes);
  const dIni = paraDate(inicio);
  const dFim = paraDate(fim);

  const [plantoes, periodosDb, folgasDb, feriadosDb, locaisDb, diariasDb] = await Promise.all([
    db.shift.findMany({
      where: { date: { gte: dIni, lte: dFim } },
      select: {
        id: true,
        date: true,
        kind: true,
        assignments: { select: { id: true, residentId: true } },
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
    db.leaveRequest.findMany({
      where: { status: "APPROVED", startDate: { lte: dFim }, endDate: { gte: dIni } },
      select: { id: true, residentId: true, startDate: true, endDate: true, shiftAssignmentId: true },
    }),
    db.holiday.findMany({ where: { date: { gte: dIni, lte: dFim } }, select: { date: true } }),
    db.site.findMany({
      where: { active: true, uses: { has: "DAILY" } },
      select: { id: true, name: true, dailyCoverage: true },
    }),
    db.dailyAssignment.findMany({
      where: { date: { gte: dIni, lte: dFim } },
      select: { id: true, date: true, siteId: true, residentId: true },
    }),
  ]);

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
  const folgas: Folga[] = folgasDb.map((f) => ({
    id: f.id,
    residenteId: f.residentId,
    inicio: diaIso(f.startDate),
    fim: diaIso(f.endDate),
    atribuicaoOrigemId: f.shiftAssignmentId,
  }));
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
    ...plantoesEmFolga(atribuidos, folgas),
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
      folgas,
    }),
  ];
}

export async function carregarRegrasFolga(): Promise<RegraFolga[]> {
  const regras = await db.leaveRule.findMany();
  return regras.map((r) => ({ ano: r.year, tipoDia: r.dayType, dias: r.offsetDays, ativa: r.active }));
}

/**
 * Recria as folgas planejadas de uma atribuição de plantão conforme as regras atuais.
 * Se a folga cair nas férias do residente, ela não é criada (a escala já mostra o aviso).
 */
export async function gerarFolgasPlanejadas(atribuicaoId: string): Promise<{ criadas: Dia[]; puladas: Dia[] }> {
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
  const [regras, feriado] = await Promise.all([
    carregarRegrasFolga(),
    db.holiday.findUnique({ where: { date: atribuicao.shift.date }, select: { id: true } }),
  ]);

  const dias = folgasPlanejadas({
    regras,
    ano: atribuicao.resident.year,
    data,
    tipo: atribuicao.shift.kind,
    feriados: new Set(feriado ? [data] : []),
  });

  const criadas: Dia[] = [];
  const puladas: Dia[] = [];
  for (const dia of dias) {
    const emFerias = await db.rotation.findFirst({
      where: {
        residentId: atribuicao.residentId,
        type: "VACATION",
        startDate: { lte: paraDate(dia) },
        endDate: { gte: paraDate(dia) },
      },
      select: { id: true },
    });
    if (emFerias) puladas.push(dia);
    else criadas.push(dia);
  }

  await db.$transaction([
    db.leaveRequest.deleteMany({ where: { shiftAssignmentId: atribuicaoId, origin: "PLANNED" } }),
    ...criadas.map((dia) =>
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
  return { criadas, puladas };
}
