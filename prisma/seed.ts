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
