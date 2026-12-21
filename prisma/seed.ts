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
import { ETAPAS } from "../src/lib/cientifico/regras";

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
for (const ano of ["R1", "R2", "R3"] as const) {
  for (let i = 1; i <= 6; i++) {
    pessoas.push({
      nome: `Residente ${ano} ${i}`,
      email: `${ano.toLowerCase()}.${i}@atlas.test`,
      role: "RESIDENT",
      ano,
    });
  }
}
// Um residente Externo (de outro programa, fictício): etiqueta "E", sem Desempenho e sem virada de ano.
pessoas.push({ nome: "Residente Externo 1", email: "e.1@atlas.test", role: "RESIDENT", ano: "E" });

const INICIO_POR_ANO: Record<ResidentYear, string> = {
  R1: "2026-03-01",
  R2: "2025-03-01",
  R3: "2024-03-01",
  E: "2026-09-01",
};

const dia = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** Dados de demonstração das escalas (fictícios). Só roda se ainda não houver rodízio. */
async function semearEscalas() {
  // Regra de exemplo, desativada: a geração automática de folgas está desligada (FOLGAS_PLANEJADAS_ATIVAS).
  await db.leaveRule.upsert({
    where: { year_dayType: { year: "R1", dayType: "SATURDAY" } },
    create: { year: "R1", dayType: "SATURDAY", offsetDays: 2, active: false, isExample: true },
    update: {},
  });

  if ((await db.rotation.count()) > 0) return;

  const residentes = (
    // O Externo fica fora da escala de demonstração (a coordenação o escala à mão).
    await db.residentProfile.findMany({ where: { year: { not: "E" } }, select: { userId: true, year: true, user: { select: { name: true } } } })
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

  let rodada = 0;
  // De 24/11 a 31/12.
  const intervalo: { de: string; ate: string }[] = [{ de: "2026-11-24", ate: "2026-12-31" }];
  for (const { de, ate } of intervalo) {
    for (let d = dia(de); d <= dia(ate); d = new Date(d.getTime() + 86400000)) {
      const iso = d.toISOString().slice(0, 10);
      const semana = d.getUTCDay();
      const util = semana >= 1 && semana <= 5 && !feriadosSet.has(iso);
      // Dia útil: só o noturno (a rotina é de quem sobra). Sábado e feriado: rotina escalada (7h–13h e
      // 7h–19h) e noturno. Domingo não tem escala.
      const domingo = semana === 0;
      const tiposDoDia: { tipo: "DAY" | "MORNING" | "NIGHT"; vagas: number }[] = domingo
        ? []
        : [
            ...(util ? [] : [{ tipo: "MORNING" as const, vagas: 1 }, { tipo: "DAY" as const, vagas: 1 }]),
            { tipo: "NIGHT", vagas: 1 },
          ];

      // Um residente por turno no dia: quem entra numa rotina não vai para a outra nem para o noturno.
      const candidatos = livres(d);
      for (const { tipo, vagas } of tiposDoDia) {
        const plantao = await db.shift.create({
          data: { date: d, kind: tipo },
        });
        for (let n = 0; n < vagas && candidatos.length > 0; n++) {
          // Escolha determinística, mas espalhada entre os anos, sem repetir o residente no dia.
          rodada += 7;
          const r = candidatos.splice((rodada + d.getUTCDate()) % candidatos.length, 1)[0];
          await db.shiftAssignment.create({ data: { shiftId: plantao.id, residentId: r.userId } });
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
            create: { date: d, siteId: locais[item.nome], residentId: item.residente.userId },
            update: {},
          });
        }
      }
    }
  }
}

/** Pedidos de troca de demonstração (fictícios; dois aguardando resposta). */
async function semearTrocas() {
  if ((await db.swapRequest.count()) > 0) return;
  const alvo = async (nome: string) =>
    (await db.user.findFirst({ where: { name: nome, residentProfile: { isNot: null } }, select: { id: true } }))?.id;
  const pedidos = [
    { nome: "Residente R1 1", texto: "Pedido de troca do noturno de 10/12 com o Residente R1 3, que fica com o meu e eu com o dele em 17/12." },
    { nome: "Residente R2 3", texto: "Gostaria de trocar a rotina de sábado 19/12 (7h às 13h) pela de 26/12, por compromisso familiar." },
  ];
  for (const p of pedidos) {
    const residentId = await alvo(p.nome);
    if (residentId) await db.swapRequest.create({ data: { residentId, text: p.texto } });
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
        targetYear: "R1",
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


/** Trabalhos científicos, produções e documentos de demonstração (fictícios). Só roda se ainda não houver projetos. */
async function semearCientifico() {
  if ((await db.project.count()) > 0) return;

  const por = async (email: string) => (await db.user.findUniqueOrThrow({ where: { email }, select: { id: true } })).id;
  const [coord, prec1, prec2, prec3, me1a, me1b, me2a, me3a] = await Promise.all([
    por("coordenacao@atlas.test"),
    por("preceptor1@atlas.test"),
    por("preceptor2@atlas.test"),
    por("preceptor3@atlas.test"),
    por("r1.1@atlas.test"),
    por("r1.2@atlas.test"),
    por("r2.1@atlas.test"),
    por("r3.1@atlas.test"),
  ]);

  const hoje = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }) + "T00:00:00Z");
  const emDias = (n: number) => new Date(hoje.getTime() + n * 86_400_000);

  type Passo = [state: "PENDING" | "IN_PROGRESS" | "DONE" | "SKIPPED", planned?: Date, done?: Date];
  const passos = (lista: Passo[]) =>
    ETAPAS.map((stage, i) => ({
      stage,
      state: lista[i]?.[0] ?? "PENDING",
      plannedDate: lista[i]?.[1] ?? null,
      doneDate: lista[i]?.[2] ?? null,
    }));

  // 1. Relato de caso aguardando o CEP, com a etapa atual atrasada.
  await db.project.create({
    data: {
      title: "Bloqueio do plano eretor da espinha e dor crônica pós-toracotomia",
      description: "Relato de um paciente fictício com dor neuropática persistente após toracotomia, tratado com bloqueio guiado por ultrassom.",
      studyType: "CASE_REPORT",
      startDate: emDias(-240),
      dueDate: emDias(120),
      currentStage: "AWAITING_APPROVAL",
      createdById: me2a,
      members: {
        create: [
          { userId: me2a, role: "LEAD" },
          { userId: prec1, role: "ADVISOR" },
          { userId: me1a, role: "COLLABORATOR" },
        ],
      },
      steps: {
        create: passos([
          ["DONE", undefined, emDias(-220)],
          ["DONE", undefined, emDias(-180)],
          ["DONE", undefined, emDias(-170)],
          ["IN_PROGRESS", emDias(-10)],
          ["SKIPPED"],
          ["SKIPPED"],
          ["PENDING", emDias(60)],
        ]),
      },
      ethics: { create: { protocolNumber: "00000000.0.0000.0000", submittedAt: emDias(-170), result: "SUBMITTED" } },
      updates: {
        create: [
          { kind: "EVENT", authorId: me2a, message: "Trabalho criado." },
          { kind: "COMMENT", authorId: prec1, message: "Falta detalhar o critério de inclusão do caso." },
        ],
      },
      productions: {
        create: {
          kind: "CONGRESS",
          title: "Bloqueio do plano eretor da espinha em dor pós-toracotomia",
          venue: "Congresso Brasileiro de Anestesiologia (exemplo)",
          modality: "Pôster",
          status: "SUBMITTED",
          date: emDias(90),
          createdById: me2a,
        },
      },
      documents: {
        create: [
          { title: "Rascunho do artigo (documento compartilhado)", storage: "LINK", url: "https://docs.example.test/rascunho-artigo", ownerId: me1a },
        ],
      },
    },
    select: { id: true },
  });

  // 2. Observacional retrospectivo atrasado (prazo e etapa vencidos).
  await db.project.create({
    data: {
      title: "Incidência de náuseas e vômitos no pós-operatório de colecistectomia",
      studyType: "RETROSPECTIVE_OBSERVATIONAL",
      startDate: emDias(-400),
      dueDate: emDias(-20),
      currentStage: "STATISTICAL_ANALYSIS",
      createdById: prec2,
      members: { create: [{ userId: me3a, role: "LEAD" }, { userId: prec2, role: "ADVISOR" }] },
      steps: {
        create: passos([
          ["DONE", undefined, emDias(-380)],
          ["DONE", undefined, emDias(-340)],
          ["DONE", undefined, emDias(-330)],
          ["DONE", undefined, emDias(-280)],
          ["DONE", undefined, emDias(-120)],
          ["IN_PROGRESS", emDias(-30)],
        ]),
      },
      ethics: { create: { protocolNumber: "00000000.0.0000.0001", submittedAt: emDias(-330), opinionAt: emDias(-290), result: "APPROVED" } },
      updates: { create: { kind: "EVENT", authorId: prec2, message: "Trabalho criado." } },
    },
  });

  // 3. Metanálise já publicada.
  await db.project.create({
    data: {
      title: "Revisão sistemática sobre sugamadex e bloqueio neuromuscular residual",
      studyType: "META_ANALYSIS",
      startDate: emDias(-500),
      dueDate: emDias(-60),
      currentStage: "CLOSED",
      createdById: coord,
      members: { create: [{ userId: me1b, role: "LEAD" }, { userId: prec3, role: "ADVISOR" }] },
      steps: {
        create: passos([
          ["DONE", undefined, emDias(-480)],
          ["DONE", undefined, emDias(-440)],
          ["SKIPPED"],
          ["SKIPPED"],
          ["SKIPPED"],
          ["DONE", undefined, emDias(-300)],
          ["DONE", undefined, emDias(-200)],
          ["DONE", undefined, emDias(-150)],
          ["DONE", undefined, emDias(-100)],
          ["DONE", undefined, emDias(-60)],
          ["DONE", undefined, emDias(-50)],
        ]),
      },
      updates: { create: { kind: "EVENT", authorId: coord, message: "Trabalho criado." } },
      productions: {
        create: {
          kind: "PUBLICATION",
          title: "Sugamadex e bloqueio neuromuscular residual: revisão sistemática",
          venue: "Revista Brasileira de Anestesiologia (exemplo)",
          status: "PUBLISHED",
          date: emDias(-60),
          url: "https://doi.org/10.0000/exemplo",
          createdById: me1b,
        },
      },
    },
  });

  // Biblioteca e Modelos (as pastas padrão vêm da migração): documentos de exemplo em forma de link.
  await db.document.createMany({
    data: [
      { title: "Guia de escrita de relato de caso (exemplo)", storage: "LINK", url: "https://docs.example.test/guia-relato-de-caso", ownerId: prec1, folderId: "pasta-biblioteca-geral" },
      { title: "Modelo de TCLE (exemplo)", storage: "LINK", url: "https://docs.example.test/modelo-tcle", ownerId: coord, folderId: "pasta-modelos-02" },
    ],
  });
}

/**
 * Desempenho: quadrimestres de 2026/2027 e notas fictícias dos residentes R2 e R3 nos anos
 * anteriores e nos quadrimestres já encerrados deste ano. Algumas notas ficam abaixo de 7 de propósito.
 * Só roda se ainda não houver notas.
 */
async function semearDesempenho() {
  await db.academicTerm.createMany({
    data: [1, 2, 3].map((numero) => ({ academicYear: 2026, number: numero })),
    skipDuplicates: true,
  });
  if ((await db.termGrade.count()) > 0) return;

  const ANOS = ["R1", "R2", "R3"] as const;
  const residentes = await db.residentProfile.findMany({
    where: { user: { email: { endsWith: "@atlas.test" } } },
    select: { userId: true, year: true, user: { select: { email: true } } },
  });
  // Nota determinística a partir de um texto (fictícia, entre 5,5 e 10).
  const nota = (semente: string) => {
    let h = 0;
    for (const c of semente) h = (h * 31 + c.charCodeAt(0)) % 9973;
    return Math.round((5.5 + (h % 451) / 100) * 4) / 4;
  };

  for (const r of residentes) {
    if (r.year === "E") continue; // Externo não tem Desempenho.
    const indiceHoje = ANOS.indexOf(r.year);
    // Anos anteriores (completos) e os dois quadrimestres encerrados de 2026/2027.
    for (let ano = 2026 - indiceHoje; ano <= 2026; ano++) {
      const residentYear = ANOS[indiceHoje - (2026 - ano)];
      for (const numero of ano === 2026 ? [1, 2] : [1, 2, 3]) {
        const termo = await db.academicTerm.upsert({
          where: { academicYear_number: { academicYear: ano, number: numero } },
          create: { academicYear: ano, number: numero },
          update: {},
        });
        const s = `${r.user.email}-${ano}-${numero}`;
        await db.termGrade.create({
          data: {
            termId: termo.id,
            residentId: r.userId,
            residentYear,
            coordinatorExam: nota(`${s}-c`),
            sbaExam: nota(`${s}-s`),
            practical: nota(`${s}-p`),
            ethical: nota(`${s}-e`),
          },
        });
      }
    }
  }
}

/**
 * Avaliação fictícia do 2º quadrimestre de 2026/2027, já finalizada e com as notas publicadas (as notas
 * Ético-profissional fictícias desse quadrimestre já estão no Histórico): a coordenação e os preceptores
 * avaliaram os residentes R1 (um preceptor optou por não avaliar um deles).
 */
async function semearAvaliacao() {
  const termo = await db.academicTerm.findUnique({
    where: { academicYear_number: { academicYear: 2026, number: 2 } },
    select: { id: true },
  });
  const versao = await db.formVersion.findFirst({
    where: { kind: "EVALUATION", publishedAt: { not: null } },
    orderBy: { version: "asc" },
    include: { questions: { orderBy: { position: "asc" } } },
  });
  if (!termo || !versao) return;
  if (
    await db.formRound.findUnique({
      where: { academicYear_period_kind: { academicYear: 2026, period: 2, kind: "EVALUATION" } },
    })
  ) {
    return;
  }

  const avaliadores = await db.user.findMany({
    where: { email: { in: ["coordenacao@atlas.test", "preceptor1@atlas.test", "preceptor2@atlas.test"] } },
    select: { id: true, role: true, email: true },
  });
  const residentes = await db.user.findMany({
    where: { email: { startsWith: "r1." }, residentProfile: { isNot: null } },
    select: { id: true, email: true },
    orderBy: { email: "asc" },
  });
  const rodada = await db.formRound.create({
    data: {
      termId: termo.id,
      academicYear: 2026,
      period: 2,
      kind: "EVALUATION",
      versionId: versao.id,
      deadline: new Date("2026-10-31T00:00:00Z"),
      status: "FINALIZED",
      finalizedAt: new Date("2026-11-03T12:00:00Z"),
      gradesPublishedAt: new Date("2026-11-04T12:00:00Z"),
    },
  });
  for (const a of avaliadores) {
    for (const [i, r] of residentes.entries()) {
      const pulou = a.email === "preceptor2@atlas.test" && i === 0;
      await db.formResponse.create({
        data: {
          roundId: rodada.id,
          respondentId: a.id,
          respondentRole: a.role,
          targetId: r.id,
          skipped: pulou,
          // Notas já publicadas: todas as avaliações foram aprovadas pela coordenação.
          ...(pulou ? {} : { review: "APPROVED" as const, reviewedAt: new Date("2026-11-03T12:00:00Z") }),
          answers: pulou
            ? undefined
            : {
                create: versao.questions.map((q, j) => ({
                  questionId: q.id,
                  // 5 a 10, variando por residente, avaliador e pergunta (fictício).
                  score: 5 + ((i * 2 + j + a.email.length) % 6),
                })),
              },
        },
      });
    }
  }
}

/**
 * Feedback fictício do 1º semestre de 2026/2027 (março a agosto), já finalizado: os residentes R2
 * avaliaram o Preceptor Um e o Coordenador Teste com o questionário em uso (notas de Nunca a Sempre,
 * alguns N/A e respostas abertas inventadas). A coordenação aprovou as respostas e invalidou uma.
 */
async function semearFeedback() {
  const versao = await db.formVersion.findFirst({
    where: { kind: "FEEDBACK", publishedAt: { not: null } },
    orderBy: { version: "desc" },
    include: { questions: { orderBy: { position: "asc" } } },
  });
  if (!versao) return;
  if (
    await db.formRound.findUnique({
      where: { academicYear_period_kind: { academicYear: 2026, period: 1, kind: "FEEDBACK" } },
    })
  ) {
    return;
  }

  const alvos = await db.user.findMany({
    where: { email: { in: ["preceptor1@atlas.test", "coordenacao@atlas.test"] } },
    select: { id: true, email: true },
    orderBy: { email: "asc" },
  });
  const coordenacao = alvos.find((a) => a.email === "coordenacao@atlas.test");
  const residentes = await db.user.findMany({
    where: { email: { startsWith: "r2." }, residentProfile: { isNot: null } },
    select: { id: true },
    orderBy: { email: "asc" },
  });
  if (!coordenacao) return;
  const FAZ_BEM = [
    "Sempre disponível para tirar dúvidas durante a indução.",
    "Explica as condutas com clareza e paciência.",
  ];
  const MUDAR = ["Poderia dar mais autonomia nos casos de baixa complexidade."];
  const julgadoEm = new Date("2026-09-08T12:00:00Z");
  const rodada = await db.formRound.create({
    data: {
      academicYear: 2026,
      period: 1,
      kind: "FEEDBACK",
      versionId: versao.id,
      deadline: new Date("2026-08-31T00:00:00Z"),
      status: "FINALIZED",
      finalizedAt: new Date("2026-09-10T12:00:00Z"),
    },
  });
  for (const [i, r] of residentes.entries()) {
    for (const [k, a] of alvos.entries()) {
      // A última resposta ao preceptor foi invalidada pela coordenação (continua guardada).
      const invalidada = a.email === "preceptor1@atlas.test" && i === residentes.length - 1;
      let aberta = 0;
      await db.formResponse.create({
        data: {
          roundId: rodada.id,
          respondentId: r.id,
          respondentRole: "RESIDENT",
          targetId: a.id,
          review: invalidada ? "INVALIDATED" : "APPROVED",
          reviewedAt: julgadoEm,
          reviewedById: coordenacao.id,
          answers: {
            create: versao.questions.flatMap((q, j): { questionId: string; score?: number | null; text?: string }[] => {
              if (q.kind === "SCALE") {
                // 2 a 5, variando por residente, preceptor e pergunta; um N/A de vez em quando (fictício).
                const na = (i + j + k) % 7 === 3;
                return [{ questionId: q.id, score: na ? null : 2 + ((i + j + k * 3) % 4) }];
              }
              const lista = aberta++ === 0 ? FAZ_BEM : MUDAR;
              const texto = (i + k) % 2 === 0 ? lista[(i + k) % lista.length] : null;
              return texto ? [{ questionId: q.id, text: texto }] : [];
            }),
          },
        },
      });
    }
  }
}

/**
 * Ocorrências fictícias: uma aguardando resposta e uma já respondida pela coordenação
 * (textos inventados). Só roda se ainda não houver ocorrências.
 */
async function semearOcorrencias() {
  if ((await db.occurrence.count()) > 0) return;
  const pessoa = async (email: string) =>
    (await db.user.findUniqueOrThrow({ where: { email }, select: { id: true } })).id;
  const [me2, me3, preceptor1, preceptor2, coordenacao] = await Promise.all([
    pessoa("r2.4@atlas.test"),
    pessoa("r3.3@atlas.test"),
    pessoa("preceptor1@atlas.test"),
    pessoa("preceptor2@atlas.test"),
    pessoa("coordenacao@atlas.test"),
  ]);
  await db.occurrenceCounter.upsert({ where: { year: 2026 }, create: { year: 2026, last: 2 }, update: { last: 2 } });
  await db.occurrence.create({
    data: {
      protocol: "OC-2026-001",
      reporterId: preceptor2,
      involvedId: me3,
      occurredOn: new Date("2026-11-10T00:00:00Z"),
      location: "Centro cirúrgico, sala 4",
      report: "Residente chegou 40 minutos depois do início da escala, sem aviso prévio. (Relato fictício.)",
      status: "ANSWERED",
      response: "Conversamos com o residente e registramos a orientação. Obrigado pelo relato. (Resposta fictícia.)",
      respondedById: coordenacao,
      respondedAt: new Date("2026-11-12T14:00:00Z"),
      createdAt: new Date("2026-11-10T22:00:00Z"),
    },
  });
  await db.occurrence.create({
    data: {
      protocol: "OC-2026-002",
      reporterId: me2,
      involvedId: preceptor1,
      otherPeople: "Técnica de enfermagem do plantão",
      occurredOn: new Date("2026-11-20T00:00:00Z"),
      location: "Sala de recuperação pós-anestésica",
      report: "Discussão em tom elevado durante a passagem de plantão, na frente da equipe. (Relato fictício.)",
      createdAt: new Date("2026-11-21T09:30:00Z"),
    },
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
  await semearTrocas();
  await semearAvisos();
  await semearCientifico();

  await semearDesempenho();
  await semearAvaliacao();
  await semearFeedback();
  await semearOcorrencias();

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
