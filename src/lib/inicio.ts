import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { listarLocais, listarResidentes } from "@/lib/escala/consultas";
import { diaDaSemanaNumero, diasEntre, ehDiaUtil, somarDias, type AnoResidencia } from "@/lib/escala/regras";
import { diaIso, paraDate } from "@/lib/escala/servico";
import { corDoServico, type CorServico } from "@/lib/escala/cores";
import { TURNO_ESCALADO } from "@/lib/escala/descricao";

/**
 * Consultas do Início (painel). Tudo aqui é leitura; quem chama decide o que cada perfil vê:
 * `publicados` = true restringe a escala ao que já foi publicado (residentes e preceptores).
 */

export type PessoaEscala = { id: string; nome: string; ano?: AnoResidencia; rascunho: boolean };

export type LocalHoje = { id: string; nome: string; cobertura: number; pessoas: PessoaEscala[] };

export type HojeNoServico = {
  diaUtil: boolean;
  feriado?: string;
  /** Domingo: não há escala. */
  domingo: boolean;
  locais: LocalHoje[];
  noturno: PessoaEscala[];
  folga: PessoaEscala[];
  /** Em estágio (interno ou externo) hoje. */
  estagio: PessoaEscala[];
  ferias: PessoaEscala[];
  /**
   * Rotina: em dia útil, os residentes ativos que não estão em nenhum outro grupo; em sábado e
   * feriado, quem foi escalado na Rotina (7h–13h ou 7h–19h).
   */
  rotina: PessoaEscala[];
};

/** Ano de cada residente; lido uma vez por carregamento da página (cache do React). */
const anos = cache(async () => {
  const residentes = await listarResidentes();
  return new Map(residentes.map((r) => [r.id, r.ano]));
});

/** Quem está em cada lugar num dia: escala diária, plantões, folgas, estágios, férias e rotina. */
export async function hojeNoServico(hoje: string, publicados: boolean): Promise<HojeNoServico> {
  const data = paraDate(hoje);
  const status = publicados ? { status: "PUBLISHED" as const } : {};
  const [locais, diarias, plantoes, folgas, feriado, anoPor, periodos, residentes] = await Promise.all([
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
    db.rotation.findMany({
      where: { startDate: { lte: data }, endDate: { gte: data }, resident: { user: { active: true, role: "RESIDENT" } } },
      select: { id: true, type: true, residentId: true, resident: { select: { user: { select: { name: true } } } } },
      orderBy: { startDate: "asc" },
    }),
    listarResidentes(),
  ]);

  const pessoa = (x: { id: string; residentId: string; status?: string; resident: { user: { name: string } } }): PessoaEscala => ({
    id: x.id,
    nome: x.resident.user.name,
    ano: anoPor.get(x.residentId),
    rascunho: x.status === "DRAFT",
  });

  const diaUtil = ehDiaUtil(hoje, new Set(feriado ? [hoje] : []));
  const domingo = diaDaSemanaNumero(hoje) === 0;
  // Dia útil: rotina é quem não aparece em nenhum outro grupo. Sábado e feriado: quem foi escalado nela.
  const ocupados = new Set([...diarias, ...plantoes, ...folgas, ...periodos].map((x) => x.residentId));
  const rotina = diaUtil
    ? residentes.filter((r) => !ocupados.has(r.id)).map((r) => ({ id: r.id, nome: r.nome, ano: r.ano, rascunho: false }))
    : plantoes.filter((p) => p.shift.kind !== "NIGHT").map(pessoa);

  return {
    diaUtil,
    domingo,
    feriado: feriado?.name,
    locais: locais.map((l) => ({
      id: l.id,
      nome: l.name,
      cobertura: l.dailyCoverage ?? 0,
      pessoas: diarias.filter((d) => d.siteId === l.id).map(pessoa),
    })),
    noturno: plantoes.filter((p) => p.shift.kind === "NIGHT").map(pessoa),
    // Duas folgas do mesmo residente no dia (manhã e tarde, por exemplo) aparecem uma vez só.
    folga: folgas.filter((f, i) => folgas.findIndex((g) => g.residentId === f.residentId) === i).map(pessoa),
    estagio: periodos.filter((p) => p.type === "STAGE").map(pessoa),
    ferias: periodos.filter((p) => p.type === "VACATION").map(pessoa),
    rotina,
  };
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
        .map((p) => ({ rotulo: TURNO_ESCALADO[p.shift.kind].rotulo, detalhe: TURNO_ESCALADO[p.shift.kind].horario, tipo: "plantao" as const })),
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

export type GrupoEstagio = {
  chave: string;
  rotulo: string;
  /** Chave da cor do serviço (as férias usam o ouro). */
  cor: CorServico | "ferias";
  externo: boolean;
  pessoas: (PessoaEscala & { ate: string })[];
};

export type TrocaEstagio = { id: string; nome: string; ano?: AnoResidencia; de: string; para: string; inicio: string };

/**
 * Estágios do Início: quem está em cada serviço (e de férias) hoje, até quando, e as trocas que
 * começam nos próximos `dias` dias (de onde o residente sai e para onde vai).
 */
export async function estagiosAgora(hoje: string, dias = 15): Promise<{ grupos: GrupoEstagio[]; trocas: TrocaEstagio[] }> {
  const limite = somarDias(hoje, dias);
  const [periodos, anoPor] = await Promise.all([
    db.rotation.findMany({
      where: {
        startDate: { lte: paraDate(limite) },
        endDate: { gte: paraDate(somarDias(hoje, -1)) },
        resident: { user: { active: true, role: "RESIDENT" } },
      },
      orderBy: { startDate: "asc" },
      select: {
        id: true,
        type: true,
        residentId: true,
        startDate: true,
        endDate: true,
        site: { select: { id: true, name: true, kind: true, color: true } },
        resident: { select: { user: { select: { name: true } } } },
      },
    }),
    anos(),
  ]);
  const rotulo = (p: (typeof periodos)[number]) => (p.type === "VACATION" ? "Férias" : (p.site?.name ?? "Estágio"));

  const grupos = new Map<string, GrupoEstagio>();
  for (const p of periodos.filter((x) => diaIso(x.startDate) <= hoje && diaIso(x.endDate) >= hoje)) {
    const chave = p.type === "VACATION" ? "ferias" : (p.site?.id ?? "estagio");
    const grupo = grupos.get(chave) ?? {
      chave,
      rotulo: rotulo(p),
      cor: p.type === "VACATION" ? ("ferias" as const) : corDoServico(p.site?.color, p.site?.kind ?? "INTERNAL"),
      externo: p.site?.kind === "EXTERNAL",
      pessoas: [],
    };
    grupo.pessoas.push({ id: p.id, nome: p.resident.user.name, ano: anoPor.get(p.residentId), rascunho: false, ate: diaIso(p.endDate) });
    grupos.set(chave, grupo);
  }

  const trocas: TrocaEstagio[] = periodos
    .filter((p) => diaIso(p.startDate) > hoje)
    .map((p) => {
      const inicio = diaIso(p.startDate);
      const vespera = somarDias(inicio, -1);
      const anterior = periodos.find(
        (x) => x.residentId === p.residentId && x.id !== p.id && diaIso(x.startDate) <= vespera && diaIso(x.endDate) >= vespera,
      );
      return {
        id: p.id,
        nome: p.resident.user.name,
        ano: anoPor.get(p.residentId),
        de: anterior ? rotulo(anterior) : "Rotina",
        para: rotulo(p),
        inicio,
      };
    });

  return {
    // Serviços em ordem alfabética, férias por último.
    grupos: [...grupos.values()].sort((a, b) =>
      a.cor === "ferias" ? 1 : b.cor === "ferias" ? -1 : a.rotulo.localeCompare(b.rotulo, "pt-BR"),
    ),
    trocas,
  };
}
