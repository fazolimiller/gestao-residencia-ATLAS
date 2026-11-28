/**
 * Cria a primeira conta da coordenação (banco de produção vazio) ou redefine a senha de um
 * coordenador que perdeu o acesso. Rode no servidor, com o DATABASE_URL de produção:
 *
 *   npm run criar-coordenador -- --nome "Nome Completo" --email pessoa@exemplo.com [--google]
 *   npm run criar-coordenador -- --redefinir-senha --email pessoa@exemplo.com
 *
 * Não usa dados fictícios e pode rodar em produção (ao contrário do seed).
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient } from "../src/generated/prisma/client";
import { AJUDA_COORDENADOR, lerArgumentos, validarPedido } from "../src/lib/coordenador-cli";
import { credenciaisGoogle } from "../src/lib/auth/google";
import { gerarSenhaTemporaria } from "../src/lib/senha-temporaria";

async function perguntar(pergunta: string): Promise<string> {
  if (!process.stdin.isTTY) return "";
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await rl.question(pergunta);
  } finally {
    rl.close();
  }
}

async function main() {
  const args = lerArgumentos(process.argv.slice(2));
  if (args.ajuda) {
    console.log(AJUDA_COORDENADOR);
    return;
  }
  if (!process.env.DATABASE_URL) throw new Error("Defina DATABASE_URL (no .env ou no ambiente).");

  if (!args.email) args.email = await perguntar("E-mail: ");
  if (!args.redefinir && !args.nome) args.nome = await perguntar("Nome completo: ");

  const lido = validarPedido(args);
  if (!lido.ok) {
    console.error(`Erro: ${lido.erro}\n\n${AJUDA_COORDENADOR}`);
    process.exitCode = 1;
    return;
  }
  const pedido = lido.pedido;

  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  try {
    const existente = await db.user.findUnique({
      where: { email: pedido.email },
      select: { id: true, role: true, accounts: { where: { providerId: "credential" }, select: { id: true } } },
    });

    if (pedido.modo === "redefinir") {
      if (!existente || existente.role !== "COORDINATOR") {
        console.error("Erro: não há coordenador com este e-mail.");
        process.exitCode = 1;
        return;
      }
      const senha = gerarSenhaTemporaria();
      const hash = await hashPassword(senha);
      const conta = existente.accounts[0];
      await db.$transaction([
        conta
          ? db.account.update({ where: { id: conta.id }, data: { password: hash } })
          : db.account.create({
              data: { id: randomUUID(), accountId: existente.id, userId: existente.id, providerId: "credential", password: hash },
            }),
        db.user.update({ where: { id: existente.id }, data: { mustChangePassword: true, active: true } }),
        db.session.deleteMany({ where: { userId: existente.id } }),
        db.auditLog.create({
          data: {
            actorId: null,
            action: "usuario.senha_redefinida",
            entity: "user",
            entityId: existente.id,
            summary: { origem: "linha de comando" },
          },
        }),
      ]);
      console.log(`Senha redefinida (conta reativada, se estava desativada).\nSenha temporária: ${senha}\nEla será trocada no próximo acesso.`);
      return;
    }

    if (existente) {
      console.error("Erro: já existe uma conta com este e-mail. Para recuperar o acesso de um coordenador, use --redefinir-senha.");
      process.exitCode = 1;
      return;
    }
    if (pedido.acesso === "google" && !credenciaisGoogle(process.env)) {
      console.error("Erro: --google exige GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET configurados.");
      process.exitCode = 1;
      return;
    }

    const senha = pedido.acesso === "senha" ? gerarSenhaTemporaria() : null;
    const id = randomUUID();
    await db.$transaction([
      db.user.create({
        data: {
          id,
          name: pedido.nome,
          email: pedido.email,
          emailVerified: true,
          role: "COORDINATOR",
          active: true,
          mustChangePassword: senha !== null,
          ...(senha
            ? {
                accounts: {
                  create: { id: randomUUID(), accountId: id, providerId: "credential", password: await hashPassword(senha) },
                },
              }
            : {}),
        },
      }),
      db.auditLog.create({
        data: {
          actorId: null,
          action: "usuario.criado",
          entity: "user",
          entityId: id,
          summary: { perfil: "COORDINATOR", acesso: pedido.acesso, origem: "linha de comando" },
        },
      }),
    ]);

    console.log(
      senha
        ? `Coordenador criado.\nSenha temporária: ${senha}\nNo primeiro acesso, a pessoa troca a senha e aceita o termo.`
        : `Coordenador criado (Só Google).\nA pessoa entra com "Entrar com Google", usando a conta Google deste e-mail, e aceita o termo.`,
    );
  } finally {
    await db.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? `Erro: ${e.message}` : e);
  process.exitCode = 1;
});
