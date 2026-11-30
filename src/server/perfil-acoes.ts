"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirUsuario } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";
import { registrarAuditoria } from "@/lib/audit";
import { db } from "@/lib/db";
import { normalizarTelefone } from "@/lib/perfil";

export type EstadoPerfil = { erro?: string; ok?: string };

const opcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v.replace(/\s+/g, " "))
    .transform((v) => (v === "" ? null : v));

const esquema = z.object({
  nome: z
    .string()
    .trim()
    .transform((v) => v.replace(/\s+/g, " "))
    .pipe(z.string().min(3, "Informe o nome completo.").max(120, "O nome pode ter até 120 caracteres.")),
  telefone: opcional(30),
  emergenciaNome: opcional(120),
  emergenciaTelefone: opcional(30),
  endereco: opcional(300),
});

/**
 * Atualiza o perfil. Sem `usuarioId` no formulário, é o da própria pessoa (id da sessão). Com
 * `usuarioId` de outra pessoa, só a coordenação pode (Usuários › perfil), conferido aqui no servidor.
 */
export async function salvarPerfil(_: EstadoPerfil, dados: FormData): Promise<EstadoPerfil> {
  const usuario = await exigirUsuario();
  const pedido = dados.get("usuarioId");
  const alvoId = typeof pedido === "string" && pedido ? pedido : usuario.id;
  const daCoordenacao = alvoId !== usuario.id;
  if (daCoordenacao && !podeFazer(usuario.perfil, "usuarios.gerenciar")) {
    return { erro: "Você só pode editar o seu próprio perfil." };
  }
  const texto = (k: string) => {
    const v = dados.get(k);
    return typeof v === "string" ? v : "";
  };
  const lido = esquema.safeParse({
    nome: texto("nome"),
    telefone: texto("telefone"),
    emergenciaNome: texto("emergenciaNome"),
    emergenciaTelefone: texto("emergenciaTelefone"),
    endereco: texto("endereco"),
  });
  if (!lido.success) return { erro: lido.error.issues[0].message };
  const v = lido.data;

  const telefone = v.telefone ? normalizarTelefone(v.telefone) : null;
  if (v.telefone && !telefone) return { erro: "Telefone inválido. Use o DDD, por exemplo (11) 91234-5678." };
  const emergenciaTelefone = v.emergenciaTelefone ? normalizarTelefone(v.emergenciaTelefone) : null;
  if (v.emergenciaTelefone && !emergenciaTelefone) {
    return { erro: "Telefone do contato de emergência inválido. Use o DDD, por exemplo (11) 91234-5678." };
  }
  if (Boolean(v.emergenciaNome) !== Boolean(emergenciaTelefone)) {
    return { erro: "Informe o nome e o telefone do contato de emergência (ou deixe os dois em branco)." };
  }

  const novo = {
    name: v.nome,
    phone: telefone,
    emergencyName: v.emergenciaNome,
    emergencyPhone: emergenciaTelefone,
    address: v.endereco,
  };
  const atual = await db.user.findUnique({
    where: { id: alvoId },
    select: { name: true, phone: true, emergencyName: true, emergencyPhone: true, address: true },
  });
  const ROTULOS: Record<keyof typeof novo, string> = {
    name: "nome",
    phone: "telefone",
    emergencyName: "contato de emergência",
    emergencyPhone: "contato de emergência",
    address: "endereço",
  };
  if (!atual) return { erro: "Usuário não encontrado." };
  const campos = [...new Set((Object.keys(novo) as (keyof typeof novo)[]).filter((k) => novo[k] !== atual[k]).map((k) => ROTULOS[k]))];
  if (campos.length === 0) return { ok: "Nada mudou." };

  await db.user.update({ where: { id: alvoId }, data: novo });
  // Só os nomes dos campos: os dados pessoais não vão para a auditoria.
  await registrarAuditoria({
    atorId: usuario.id,
    acao: daCoordenacao ? "perfil.atualizado_pela_coordenacao" : "perfil.atualizado",
    entidade: "user",
    entidadeId: alvoId,
    resumo: { campos },
  });
  revalidatePath("/", "layout");
  return { ok: "Perfil salvo." };
}
