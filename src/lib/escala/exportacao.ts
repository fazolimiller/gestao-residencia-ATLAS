import "server-only";
import { db } from "@/lib/db";
import type { UsuarioSessao } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";
import { nomeDoMes } from "@/lib/escala/descricao";
import { diaDaSemanaNumero, diasEntre, ehDiaUtil } from "@/lib/escala/regras";
import { diaIso, limitesDoMes, paraDate } from "@/lib/escala/servico";
import type { DadosEscalaPdf, LinhaEscalaPdf } from "@/lib/escala/pdf";
import { SEMANA_CURTA, ddmm } from "@/lib/datas";
import { folgaCobreTurno, type MeioTurno } from "@/lib/escala/folga-turno";

const SEMANA = SEMANA_CURTA;

/**
 * Monta a escala do mês para exportação, com a mesma visibilidade da tela:
 * a coordenação recebe tudo (rascunhos marcados com *); os demais só o que foi publicado.
 */
export async function montarEscalaParaExportar(mes: string, usuario: UsuarioSessao): Promise<DadosEscalaPdf> {
  const coordenacao = podeFazer(usuario.perfil, "escala.gerenciar");
  const { inicio, fim } = limitesDoMes(mes);
  const intervalo = { gte: paraDate(inicio), lte: paraDate(fim) };
  const somentePublicado = coordenacao ? {} : { status: "PUBLISHED" as const };

  const [locais, plantoes, diarias, feriadosDb, folgas] = await Promise.all([
    db.site.findMany({
      where: { active: true, uses: { has: "DAILY" } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    db.shiftAssignment.findMany({
      where: { shift: { date: intervalo }, ...somentePublicado },
      select: {
        status: true,
        shift: { select: { date: true, kind: true } },
        resident: { select: { user: { select: { name: true } } } },
      },
      orderBy: { createdAt: "asc" },
    }),
    db.dailyAssignment.findMany({
      where: { date: intervalo, ...somentePublicado },
      select: { date: true, siteId: true, status: true, resident: { select: { user: { select: { name: true } } } } },
      orderBy: { createdAt: "asc" },
    }),
    db.holiday.findMany({ where: { date: intervalo }, select: { date: true, name: true } }),
    db.leaveRequest.findMany({
      where: {
        status: "APPROVED",
        startDate: { lte: intervalo.lte },
        endDate: { gte: intervalo.gte },
        // Folga planejada só entra quando o plantão de origem já foi publicado (para quem não é da coordenação).
        ...(coordenacao ? {} : { OR: [{ shiftAssignmentId: null }, { shiftAssignment: { status: "PUBLISHED" as const } }] }),
      },
      select: { startDate: true, endDate: true, period: true, resident: { select: { user: { select: { name: true } } } } },
    }),
  ]);

  let temRascunho = false;
  const marca = (nome: string, rascunho: boolean) => {
    if (rascunho) temRascunho = true;
    return rascunho ? `${nome} *` : nome;
  };

  const feriados = new Map(feriadosDb.map((f) => [diaIso(f.date), f.name]));
  const feriadosSet = new Set(feriados.keys());

  const folgaNoTurno = (d: string, meio: MeioTurno) => [
    ...new Set(
      folgas
        .filter((f) => diaIso(f.startDate) <= d && diaIso(f.endDate) >= d && folgaCobreTurno(f.period, meio))
        .map((f) => f.resident.user.name),
    ),
  ];

  const linhas: LinhaEscalaPdf[] = diasEntre(inicio, fim).map((d) => ({
    dia: ddmm(d),
    semana: SEMANA[diaDaSemanaNumero(d)],
    feriado: feriados.get(d),
    naoUtil: !ehDiaUtil(d, feriadosSet),
    // Duas folgas planejadas do mesmo residente no mesmo dia (de plantões diferentes) saem uma vez só.
    folga: {
      manha: folgaNoTurno(d, "MORNING"),
      tarde: folgaNoTurno(d, "AFTERNOON"),
    },
    celulas: [
      ...locais.map((l) =>
        diarias
          .filter((x) => diaIso(x.date) === d && x.siteId === l.id)
          .map((x) => marca(x.resident.user.name, x.status === "DRAFT")),
      ),
      plantoes
        .filter((x) => diaIso(x.shift.date) === d && x.shift.kind === "NIGHT")
        .map((x) => marca(x.resident.user.name, x.status === "DRAFT")),
      ...(["MORNING", "DAY"] as const).map((tipo) =>
        plantoes
          .filter((x) => diaIso(x.shift.date) === d && x.shift.kind === tipo)
          .map((x) => marca(x.resident.user.name, x.status === "DRAFT")),
      ),
    ],
  }));

  return {
    titulo: `Escala de ${nomeDoMes(mes)}`,
    // Mesma ordem da tela: escala diária, Noturno, Folga (7h–13h e 13h–19h) e, por último, Rotina.
    colunas: [...locais.map((l) => l.name), "Noturno 19h–22h", "Rotina 7h–13h", "Rotina 7h–19h"],
    posicaoFolga: locais.length + 1,
    linhas,
    geradoEm: new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date()),
    temRascunho,
  };
}
