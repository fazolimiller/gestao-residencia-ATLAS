import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { listarLocais, listarResidentes } from "@/lib/escala/consultas";
import { diaDaSemanaNumero, diasEntre, ehDiaUtil, somarDias, type AnoResidencia } from "@/lib/escala/regras";
import { diaIso, paraDate } from "@/lib/escala/servico";

/**
 * Consultas do Início (painel). Tudo aqui é leitura; quem chama decide o que cada perfil vê:
 * `publicados` = true restringe a escala ao que já foi publicado (residentes e preceptores).
 */

export type PessoaEscala = { id: string; nome: string; ano?: AnoResidencia; rascunho: boolean };

export type LocalHoje = { id: string; nome: string; cobertura: number; pessoas: PessoaEscala[] };

export type HojeNoServico = {
  diaUtil: boolean;
  feriado?: string;
  locais: LocalHoje[];
  diurno: PessoaEscala[];
  noturno: PessoaEscala[];
  folga: PessoaEscala[];
};

export type DiaDaSemana = {
  dia: string;
  fimDeSemanaOuFeriado: boolean;
  diurno: PessoaEscala[];
  noturno: PessoaEscala[];
};

/** Ano de cada residente; lido uma vez por carregamento da página (cache do React). */
const anos = cache(async () => {
  const residentes = await listarResidentes();
  return new Map(residentes.map((r) => [r.id, r.ano]));
});

/** Quem está em cada lugar num dia: escala diária, plantões e folgas. */
export async function hojeNoServico(hoje: string, publicados: boolean): Promise<HojeNoServico> {
  const data = paraDate(hoje);
  const status = publicados ? { status: "PUBLISHED" as const } : {};
  const [locais, diarias, plantoes, folgas, feriado, anoPor] = await Promise.all([
    listarLocais("DAILY"),
    db.dailyAssignment.findMany({
      where: { date: data, ...status },
      select: { id: true, siteId: true, status: true, residentId: true, resident: { select: { user: { select: { name: true } } } } },
      orderBy: { createdAt: "asc" },
    }),
    db.shiftAssignment.findMany({
      where: { shift: { date: data }, ...status },
      select: {
        id: true,
        status: true,
        residentId: true,
        shift: { select: { kind: true } },
        resident: { select: { user: { select: { name: true } } } },
      },
      orderBy: { createdAt: "asc" },
    }),
    db.leaveRequest.findMany({
      where: {
        status: "APPROVED",
        startDate: { lte: data },
        endDate: { gte: data },
        ...(publicados ? { OR: [{ shiftAssignmentId: null }, { shiftAssignment: { status: "PUBLISHED" as const } }] } : {}),
      },
      select: { id: true, residentId: true, resident: { select: { user: { select: { name: true } } } } },
    }),
    db.holiday.findFirst({ where: { date: data }, select: { name: true } }),
    anos(),
  ]);

  const pessoa = (x: { id: string; residentId: string; status?: string; resident: { user: { name: string } } }): PessoaEscala => ({
    id: x.id,
    nome: x.resident.user.name,
    ano: anoPor.get(x.residentId),
    rascunho: x.status === "DRAFT",
  });

  return {
    diaUtil: ehDiaUtil(hoje, new Set(feriado ? [hoje] : [])),
    feriado: feriado?.name,
    locais: locais.map((l) => ({
      id: l.id,
      nome: l.name,
      cobertura: l.dailyCoverage ?? 0,
      pessoas: diarias.filter((d) => d.siteId === l.id).map(pessoa),
    })),
    diurno: plantoes.filter((p) => p.shift.kind === "DAY").map(pessoa),
    noturno: plantoes.filter((p) => p.shift.kind === "NIGHT").map(pessoa),
    folga: folgas.map(pessoa),
  };
}

/** Plantões (diurno e noturno) dos 7 dias a partir de `inicio`. */
export async function plantoesDaSemana(inicio: string, publicados: boolean): Promise<DiaDaSemana[]> {
  const fim = somarDias(inicio, 6);
  const [plantoes, feriados, anoPor] = await Promise.all([
    db.shiftAssignment.findMany({
      where: { shift: { date: { gte: paraDate(inicio), lte: paraDate(fim) } }, ...(publicados ? { status: "PUBLISHED" as const } : {}) },
      select: {
        id: true,
        status: true,
        residentId: true,
        shift: { select: { date: true, kind: true } },
        resident: { select: { user: { select: { name: true } } } },
      },
      orderBy: { createdAt: "asc" },
    }),
    db.holiday.findMany({ where: { date: { gte: paraDate(inicio), lte: paraDate(fim) } }, select: { date: true } }),
    anos(),
  ]);
  const setFeriados = new Set(feriados.map((f) => diaIso(f.date)));
  return diasEntre(inicio, fim).map((dia) => {
    const doDia = plantoes.filter((p) => diaIso(p.shift.date) === dia);
    const pessoa = (p: (typeof plantoes)[number]): PessoaEscala => ({
      id: p.id,
      nome: p.resident.user.name,
      ano: anoPor.get(p.residentId),
      rascunho: p.status === "DRAFT",
    });
    return {
      dia,
      fimDeSemanaOuFeriado: !ehDiaUtil(dia, setFeriados),
      diurno: doDia.filter((p) => p.shift.kind === "DAY").map(pessoa),
      noturno: doDia.filter((p) => p.shift.kind === "NIGHT").map(pessoa),
    };
  });
}

export type CompromissoDoDia = { dia: string; fimDeSemanaOuFeriado: boolean; itens: { rotulo: string; detalhe?: string; tipo: "diaria" | "plantao" | "folga" }[] };

/** A semana de um residente (só o que já foi publicado). */
export async function semanaDoResidente(residenteId: string, inicio: string): Promise<CompromissoDoDia[]> {
  const fim = somarDias(inicio, 6);
  const intervalo = { gte: paraDate(inicio), lte: paraDate(fim) };
  const [plantoes, diarias, folgas, feriados] = await Promise.all([
    db.shiftAssignment.findMany({
      where: { residentId: residenteId, status: "PUBLISHED", shift: { date: intervalo } },
      select: { shift: { select: { date: true, kind: true } } },
    }),
    db.dailyAssignment.findMany({
      where: { residentId: residenteId, status: "PUBLISHED", date: intervalo },
      select: { date: true, site: { select: { name: true } } },
    }),
    db.leaveRequest.findMany({
      where: {
        residentId: residenteId,
        status: "APPROVED",
        startDate: { lte: intervalo.lte },
        endDate: { gte: intervalo.gte },
        OR: [{ shiftAssignmentId: null }, { shiftAssignment: { status: "PUBLISHED" } }],
      },
      select: { startDate: true, endDate: true },
    }),
    db.holiday.findMany({ where: { date: intervalo }, select: { date: true } }),
  ]);
  const setFeriados = new Set(feriados.map((f) => diaIso(f.date)));
  return diasEntre(inicio, fim).map((dia) => ({
    dia,
    fimDeSemanaOuFeriado: !ehDiaUtil(dia, setFeriados),
    itens: [
      ...diarias.filter((d) => diaIso(d.date) === dia).map((d) => ({ rotulo: d.site.name, detalhe: "7h–19h", tipo: "diaria" as const })),
      ...plantoes
        .filter((p) => diaIso(p.shift.date) === dia)
        .map((p) =>
          p.shift.kind === "DAY"
            ? { rotulo: "Diurno", detalhe: "7h–19h", tipo: "plantao" as const }
            : { rotulo: "Noturno", detalhe: "19h–22h", tipo: "plantao" as const },
        ),
      // Uma folga por dia basta, mesmo que duas regras gerem folga no mesmo dia.
      ...(folgas.some((f) => diaIso(f.startDate) <= dia && diaIso(f.endDate) >= dia)
        ? [{ rotulo: "Folga", tipo: "folga" as const }]
        : []),
    ],
  }));
}

export type PeriodoLinha = { id: string; rotulo: string; tipo: "INTERNAL" | "EXTERNAL" | "FERIAS"; inicio: string; fim: string };

/** Estágios e férias do residente no ano, para a linha do tempo do Início. */
export async function estagiosDoAno(residenteId: string, ano: number): Promise<PeriodoLinha[]> {
  const periodos = await db.rotation.findMany({
    where: { residentId: residenteId, startDate: { lte: paraDate(`${ano}-12-31`) }, endDate: { gte: paraDate(`${ano}-01-01`) } },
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

/** Quantos itens do mês ainda estão em rascunho e em quantos dias há algo escalado. */
export async function rascunhosDoMes(inicio: string, fim: string) {
  const intervalo = { gte: paraDate(inicio), lte: paraDate(fim) };
  const [plantoes, diarias] = await Promise.all([
    db.shiftAssignment.findMany({ where: { shift: { date: intervalo } }, select: { status: true, shift: { select: { date: true } } } }),
    db.dailyAssignment.findMany({ where: { date: intervalo }, select: { status: true, date: true } }),
  ]);
  const rascunhos = plantoes.filter((p) => p.status === "DRAFT").length + diarias.filter((d) => d.status === "DRAFT").length;
  const dias = new Set([...plantoes.map((p) => diaIso(p.shift.date)), ...diarias.map((d) => diaIso(d.date))]);
  return { rascunhos, diasComEscala: dias.size, totalDias: diasEntre(inicio, fim).length };
}

export { diaDaSemanaNumero };
