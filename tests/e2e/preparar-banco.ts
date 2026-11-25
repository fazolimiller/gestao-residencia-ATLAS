import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import { Client } from "pg";

const URL_E2E = "postgresql://atlas:atlas_dev_local@localhost:5432/atlas_e2e";
const URL_ADMIN = "postgresql://atlas:atlas_dev_local@localhost:5432/postgres";

/** Recria o banco de testes do zero: migrações + seeds fictícios. */
export default async function prepararBanco() {
  const admin = new Client({ connectionString: URL_ADMIN });
  await admin.connect();
  await admin.query("DROP DATABASE IF EXISTS atlas_e2e WITH (FORCE)");
  await admin.query("CREATE DATABASE atlas_e2e");
  await admin.end();

  rmSync(".armazenamento-e2e", { recursive: true, force: true });

  const env = { ...process.env, DATABASE_URL: URL_E2E, NODE_ENV: "development" } as NodeJS.ProcessEnv;
  execSync("npx prisma migrate deploy", { env, stdio: "inherit" });
  execSync("npx tsx prisma/seed.ts", { env, stdio: "inherit" });
}
