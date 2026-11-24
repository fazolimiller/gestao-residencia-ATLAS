/**
 * Seeds de DESENVOLVIMENTO. Todas as pessoas e e-mails são fictícios (domínio .test).
 * Nunca colocar dados reais aqui.
 *
 * Todas as contas nascem com a senha temporária abaixo e precisam trocá-la
 * (e aceitar o termo) no primeiro acesso, como em produção.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient, type ResidentYear, type Role } from "../src/generated/prisma/client";

import { TERMO_VERSAO } from "../src/lib/termo";
import { feriadosNacionais } from "../src/lib/escala/feriados";
import { folgasPlanejadas } from "../src/lib/escala/regras";

if (process.env.NODE_ENV === "production") {
  throw new Error("O seed de desenvolvimento não pode rodar em produção.");
}

const SENHA_TEMPORARIA = process.env.SEED_PASSWORD ?? "Atlas-Dev-2026";
const EMAIL_ADMIN_TESTE = "admin@atlas.test";
const SENHA_ADMIN_TESTE = "admin";

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

type Pessoa = { nome: string; email: string; role: Role; ano?: ResidentYear };

const pessoas: Pessoa[] = [
  { nome: "Coordenador Teste", email: "coordenacao@atlas.test", role: "COORDINATOR" },
  { nome: "Preceptor Um", email: "preceptor1@atlas.test", role: "PRECEPTOR" },
  { nome: "Preceptor Dois", email: "preceptor2@atlas.test", role: "PRECEPTOR" },
  { nome: "Preceptor Três", email: "preceptor3@atlas.test", role: "PRECEPTOR" },
];

// 6 residentes por ano.
for (const ano of ["ME1", "ME2", "ME3"] as const) {
  for (let i = 1; i <= 6; i++) {
    pessoas.push({
      nome: `Residente ${ano} ${i}`,
      email: `${ano.toLowerCase()}.${i}@atlas.test`,
      role: "RESIDENT",
      ano,
    });
  }
}

const INICIO_POR_ANO: Record<ResidentYear, string> = {
  ME1: "2026-03-01",
  ME2: "2025-03-01",
  ME3: "2024-03-01",
};

const dia = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** Dados de demonstração das escalas (fictícios). Só roda se ainda não houver rodízio. */
async function semearEscalas() {
  // Regra de exemplo, marcada como exemplo até a coordenação confirmar.
  await db.leaveRule.upsert({
    where: { year_dayType: { year: "ME1", dayType: "SATURDAY" } },
    create: { year: "ME1", dayType: "SATURDAY", offsetDays: 2, active: true, isExample: true },
    update: {},
  });

  if ((await db.rotation.count()) > 0) return;

  const residentes = (
    await db.residentProfile.findMany({ select: { userId: true, year: true, user: { select: { name: true } } } })
  ).sort((a, b) => a.year.localeCompare(b.year) || a.user.name.localeCompare(b.user.name, "pt-BR"));
  const estagios = await db.site.findMany({ where: { uses: { has: "ROTATION" } }, orderBy: { name: "asc" } });
  const locais = Object.fromEntries((await db.site.findMany()).map((s) => [s.name, s.id]));
  if (residentes.length === 0 || estagios.length === 0) return;

  // Blocos de 30 dias a partir de 01/01/2026: cerca de 1 em cada 3 é estágio; 1 é férias.
  const periodos: { residentId: string; type: "STAGE" | "VACATION"; siteId: string | null; ini: Date; fim: Date }[] = [];
  residentes.forEach((r, i) => {
    for (let k = 0; k < 12; k++) {
      const ini = new Date(dia("2026-01-01").getTime() + k * 30 * 86400000);
      const fim = new Date(ini.getTime() + 29 * 86400000);
      if (k === i % 12) periodos.push({ residentId: r.userId, type: "VACATION", siteId: null, ini, fim });
      else if ((k + i) % 3 === 0) {
        periodos.push({ residentId: r.userId, type: "STAGE", siteId: estagios[(i + k) % estagios.length].id, ini, fim });
      }
    }
  });
  await db.rotation.createMany({
    data: periodos.map((p) => ({ residentId: p.residentId, type: p.type, siteId: p.siteId, startDate: p.ini, endDate: p.fim })),
  });

  const ocupado = (residentId: string, d: Date) =>
    periodos.some((p) => p.residentId === residentId && p.ini <= d && p.fim >= d);
  const livres = (d: Date) => residentes.filter((r) => !ocupado(r.userId, d));
  const feriadosSet = new Set((await db.holiday.findMany()).map((h) => h.date.toISOString().slice(0, 10)));
  const regras = (await db.leaveRule.findMany()).map((r) => ({
    ano: r.year,
    tipoDia: r.dayType,
    dias: r.offsetDays,
    ativa: r.active,
  }));

  let rodada = 0;
  // 24 a 30/11 publicados; dezembro em rascunho.
  const intervalo: { de: string; ate: string; status: "PUBLISHED" | "DRAFT" }[] = [
    { de: "2026-11-24", ate: "2026-11-30", status: "PUBLISHED" },
    { de: "2026-12-01", ate: "2026-12-31", status: "DRAFT" },
  ];
  for (const { de, ate, status } of intervalo) {
    for (let d = dia(de); d <= dia(ate); d = new Date(d.getTime() + 86400000)) {
      const iso = d.toISOString().slice(0, 10);
      const semana = d.getUTCDay();
      const util = semana >= 1 && semana <= 5 && !feriadosSet.has(iso);
      // O 7h às 19h em dia útil é rotina e não vira plantão. Fim de semana e feriado têm diurno e noturno.
      const tiposDoDia: { tipo: "DAY" | "NIGHT"; vagas: number }[] = [
        ...(util ? [] : [{ tipo: "DAY" as const, vagas: 2 }]),
        { tipo: "NIGHT", vagas: 1 },
      ];

      for (const { tipo, vagas } of tiposDoDia) {
        const plantao = await db.shift.create({
          data: { date: d, kind: tipo },
        });
        const candidatos = livres(d);
        for (let n = 0; n < vagas && candidatos.length > 0; n++) {
          // Escolha determinística, mas espalhada entre os anos, sem repetir o residente no plantão.
          rodada += 7;
          const r = candidatos.splice((rodada + d.getUTCDate()) % candidatos.length, 1)[0];
          const atribuicao = await db.shiftAssignment.create({ data: { shiftId: plantao.id, residentId: r.userId, status } });
          for (const f of folgasPlanejadas({ regras, ano: r.year, data: iso, tipo, feriados: feriadosSet })) {
            const df = dia(f);
            if (!ocupado(r.userId, df)) {
              await db.leaveRequest.create({
                data: {
                  residentId: r.userId,
                  startDate: df,
                  endDate: df,
                  origin: "PLANNED",
                  status: "APPROVED",
                  leaveType: "Folga planejada",
                  shiftAssignmentId: atribuicao.id,
                },
              });
            }
          }
        }
      }

      // Escalas diárias em dias úteis (dois dias sem cobertura no ambulatório, para exibir o alerta).
      if (util) {
        const faltaAmbulatorio = iso === "2026-12-21" || iso === "2026-12-22";
        const disponiveis = livres(d);
        const doDia = [
          { nome: "Endoscopia", residente: disponiveis[(rodada + 1) % Math.max(disponiveis.length, 1)] },
          ...(faltaAmbulatorio ? [] : [{ nome: "Ambulatório", residente: disponiveis[(rodada + 2) % Math.max(disponiveis.length, 1)] }]),
        ];
        for (const item of doDia) {
          if (!item.residente) continue;
          await db.dailyAssignment.upsert({
            where: { date_siteId_residentId: { date: d, siteId: locais[item.nome], residentId: item.residente.userId } },
            create: { date: d, siteId: locais[item.nome], residentId: item.residente.userId, status },
            update: {},
          });
        }
      }
    }
  }
}

/** Pedidos de folga de demonstração (dois pendentes). */
async function semearPedidos() {
  if ((await db.leaveRequest.count({ where: { origin: "REQUESTED" } })) > 0) return;
  const alvo = async (nome: string) =>
    (await db.user.findFirst({ where: { name: nome, residentProfile: { isNot: null } }, select: { id: true } }))?.id;
  const pedidos = [
    { nome: "Residente ME1 1", ini: "2026-12-10", fim: "2026-12-11", tipo: "Congresso ou curso", motivo: "Congresso de anestesiologia." },
    { nome: "Residente ME2 3", ini: "2026-12-18", fim: "2026-12-18", tipo: "Folga", motivo: null },
  ];
  for (const p of pedidos) {
    const residentId = await alvo(p.nome);
    if (!residentId) continue;
    await db.leaveRequest.create({
      data: {
        residentId,
        startDate: dia(p.ini),
        endDate: dia(p.fim),
        origin: "REQUESTED",
        status: "PENDING",
        leaveType: p.tipo,
        justification: p.motivo,
      },
    });
  }
}

/** Avisos de demonstração (fictícios). */
async function semearAvisos() {
  if ((await db.announcement.count()) > 0) return;
  const autor = await db.user.findFirst({ where: { role: "COORDINATOR", email: "coordenacao@atlas.test" }, select: { id: true } });
  if (!autor) return;
  await db.announcement.createMany({
    data: [
      {
        title: "Reunião geral da residência",
        body: "Reunião com toda a equipe para alinhar a escala de dezembro e os feriados.\nPresença de todos os residentes e preceptores.",
        category: "Evento",
        eventDate: dia("2026-12-02"),
        authorId: autor.id,
        audience: "ALL",
        pinned: true,
      },
      {
        title: "Prova teórica do primeiro ano",
        body: "A prova teórica dos residentes do primeiro ano acontece na data indicada. Chegar 15 minutos antes.",
        category: "Prova",
        eventDate: dia("2026-12-12"),
        authorId: autor.id,
        audience: "YEAR",
        targetYear: "ME1",
      },
      {
        title: "Entrega do relatório de estágio",
        body: "Lembrete: o relatório do estágio do mês deve ser entregue à coordenação até o fim do estágio.",
        category: "Obrigação",
        authorId: autor.id,
        audience: "ROLE",
        targetRole: "RESIDENT",
      },
    ],
  });
}

async function main() {
  const hash = await hashPassword(SENHA_TEMPORARIA);

  for (const p of pessoas) {
    const existente = await db.user.findUnique({ where: { email: p.email }, select: { id: true } });
    if (existente) continue;

    const id = randomUUID();
    await db.user.create({
      data: {
        id,
        name: p.nome,
        email: p.email,
        emailVerified: true,
        role: p.role,
        active: true,
        mustChangePassword: true,
        accounts: {
          create: { id: randomUUID(), accountId: id, providerId: "credential", password: hash },
        },
        ...(p.role === "RESIDENT" && p.ano
          ? { residentProfile: { create: { year: p.ano, startDate: new Date(INICIO_POR_ANO[p.ano]) } } }
          : {}),
        ...(p.role === "PRECEPTOR" ? { staffProfile: { create: {} } } : {}),
      },
    });
  }

  // Serviços e locais (nomes genéricos, sem instituições reais).
  const servicos = [
    { name: "Intensiva", kind: "INTERNAL", uses: ["ROTATION"], dailyCoverage: 0 },
    { name: "UTI Neonatal", kind: "INTERNAL", uses: ["ROTATION"], dailyCoverage: 0 },
    { name: "Transplante", kind: "INTERNAL", uses: ["ROTATION"], dailyCoverage: 0 },
    { name: "Optativo", kind: "EXTERNAL", uses: ["ROTATION"], dailyCoverage: 0 },
    { name: "Trauma", kind: "EXTERNAL", uses: ["ROTATION"], dailyCoverage: 0 },
    { name: "Obstetrícia", kind: "EXTERNAL", uses: ["ROTATION"], dailyCoverage: 0 },
    { name: "Endoscopia", kind: "INTERNAL", uses: ["DAILY"], dailyCoverage: 1 },
    { name: "Ambulatório", kind: "INTERNAL", uses: ["DAILY"], dailyCoverage: 1 },
  ] as const;
  for (const s of servicos) {
    await db.site.upsert({
      where: { name: s.name },
      create: { name: s.name, kind: s.kind, uses: [...s.uses], dailyCoverage: s.dailyCoverage },
      update: {},
    });
  }

  // Feriados nacionais de 2026 e 2027.
  for (const ano of [2026, 2027]) {
    await db.holiday.createMany({
      data: feriadosNacionais(ano).map((f) => ({ date: new Date(`${f.data}T00:00:00Z`), name: f.nome })),
      skipDuplicates: true,
    });
  }

  await semearEscalas();
  await semearPedidos();
  await semearAvisos();

  // Conta de atalho SOMENTE para testes locais: senha fraca de propósito e sem
  // primeiro acesso. Nunca existe em produção (o seed recusa rodar lá).
  const admin = await db.user.findUnique({ where: { email: EMAIL_ADMIN_TESTE }, select: { id: true } });
  if (!admin) {
    const id = randomUUID();
    await db.user.create({
      data: {
        id,
        name: "Administrador de Teste",
        email: EMAIL_ADMIN_TESTE,
        emailVerified: true,
        role: "COORDINATOR",
        active: true,
        mustChangePassword: false,
        accounts: {
          create: {
            id: randomUUID(),
            accountId: id,
            providerId: "credential",
            password: await hashPassword(SENHA_ADMIN_TESTE),
          },
        },
        termAcceptances: { create: { termVersion: TERMO_VERSAO } },
      },
    });
  }
  console.log(`Seed concluído: ${pessoas.length} contas fictícias + admin de teste (as já existentes foram mantidas).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
