"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirPermissao } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/audit";
import { db } from "@/lib/db";
import { hojeBrasil } from "@/lib/datas";
import { paraDate } from "@/lib/escala/servico";
import { ciclosParaMatrizes, emailDaMatriz, MAXIMO_DE_VAGAS_POR_VEZ, nomeDaMatriz, proximosNumeros } from "@/lib/matrizes";
import { cicloDaData, inicioDoCiclo } from "@/lib/virada-ano";

export type EstadoMatriz = { erro?: string; ok?: string };

const esquemaAbrir = z.object({
  ciclo: z.coerce.number({ error: "Escolha o ano de entrada." }).int(),
  quantidade: z.coerce
    .number({ error: "Informe quantas matrizes abrir." })
    .int("Informe um número inteiro.")
    .min(1, "Abra ao menos uma matriz.")
    .max(MAXIMO_DE_VAGAS_POR_VEZ, `Abra no máximo ${MAXIMO_DE_VAGAS_POR_VEZ} de uma vez.`),
});

function revalidar() {
  revalidatePath("/admin/usuarios");
  revalidatePath("/escalas/rodizio");
  revalidatePath("/escalas/mes");
}

/** Abre matrizes (vagas de R1 sem nome) do ano de entrada escolhido, para já entrarem na escala. */
export async function abrirMatrizes(_: EstadoMatriz, dados: FormData): Promise<EstadoMatriz> {
  const ator = await exigirPermissao("usuarios.gerenciar");
  const lido = esquemaAbrir.safeParse({ ciclo: dados.get("ciclo"), quantidade: dados.get("quantidade") });
  if (!lido.success) return { erro: lido.error.issues[0].message };
  const { ciclo, quantidade } = lido.data;
  if (!ciclosParaMatrizes(cicloDaData(hojeBrasil())).includes(ciclo)) return { erro: "Ano de entrada fora do período permitido." };

  const existentes = await db.user.findMany({ where: { role: "PLACEHOLDER" }, select: { name: true } });
  const numeros = proximosNumeros(
    existentes.map((m) => m.name),
    ciclo,
    quantidade,
  );
  const inicio = paraDate(inicioDoCiclo(ciclo));

  await db.$transaction(
    numeros.map((n) => {
      const id = randomUUID();
      return db.user.create({
        data: {
          id,
          name: nomeDaMatriz(ciclo, n),
          email: emailDaMatriz(id),
          emailVerified: false,
          role: "PLACEHOLDER",
          active: true,
          mustChangePassword: false,
          residentProfile: { create: { year: "R1", startDate: inicio } },
        },
      });
    }),
  );

  await registrarAuditoria({
    atorId: ator.id,
    acao: "matriz.aberta",
    entidade: "user",
    resumo: { ciclo, quantidade, numeros },
  });
  revalidar();
  return { ok: `${quantidade === 1 ? "Matriz aberta" : `${quantidade} matrizes abertas`} para os R1 que entram em 01/03/${ciclo}.` };
}

/** Exclui uma matriz que ainda não virou conta, junto com o que foi escalado nela. */
export async function excluirMatriz(matrizId: string): Promise<EstadoMatriz> {
  const ator = await exigirPermissao("usuarios.gerenciar");
  const matriz = await db.user.findUnique({ where: { id: matrizId }, select: { id: true, name: true, role: true } });
  if (!matriz || matriz.role !== "PLACEHOLDER") return { erro: "Matriz não encontrada." };

  // Estágios, plantões, escala diária e folgas da matriz saem junto (exclusão em cascata).
  await db.user.delete({ where: { id: matriz.id } });
  await registrarAuditoria({
    atorId: ator.id,
    acao: "matriz.excluida",
    entidade: "user",
    entidadeId: matriz.id,
    resumo: { nome: matriz.name },
  });
  revalidar();
  return { ok: `${matriz.name} excluída.` };
}
