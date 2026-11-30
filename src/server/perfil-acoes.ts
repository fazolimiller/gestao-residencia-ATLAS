"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirUsuario } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";
import { registrarAuditoria } from "@/lib/audit";
import { db } from "@/lib/db";
import { hojeBrasil } from "@/lib/datas";
import {
  nascimentoValido,
  normalizarCpf,
  normalizarCrm,
  normalizarRg,
  normalizarTelefone,
  ufValida,
} from "@/lib/perfil";

export type EstadoPerfil = { erro?: string; ok?: string };

const igual = (a: string | Date | null, b: string | Date | null) =>
  a instanceof Date || b instanceof Date ? (a as Date | null)?.getTime() === (b as Date | null)?.getTime() : a === b;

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
  nascimento: opcional(10),
  crm: opcional(20),
  crmUf: opcional(2),
  cpf: opcional(20),
  rg: opcional(30),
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
    nascimento: texto("nascimento"),
    crm: texto("crm"),
    crmUf: texto("crmUf"),
    cpf: texto("cpf"),
    rg: texto("rg"),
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

  if (v.nascimento && !nascimentoValido(v.nascimento, hojeBrasil())) return { erro: "Data de nascimento inválida." };
  const crm = v.crm ? normalizarCrm(v.crm) : null;
  if (v.crm && !crm) return { erro: "CRM inválido. Informe só o número (até 8 dígitos)." };
  if (v.crmUf && !ufValida(v.crmUf)) return { erro: "Escolha o estado do CRM." };
  if (Boolean(crm) !== Boolean(v.crmUf)) return { erro: "Informe o número do CRM e o estado (ou deixe os dois em branco)." };
  const cpf = v.cpf ? normalizarCpf(v.cpf) : null;
  if (v.cpf && !cpf) return { erro: "CPF inválido. Confira os números." };
  const rg = v.rg ? normalizarRg(v.rg) : null;
  if (v.rg && !rg) return { erro: "RG inválido. Use só letras, números, ponto, hífen ou barra." };

  const novo = {
    name: v.nome,
    phone: telefone,
    emergencyName: v.emergenciaNome,
    emergencyPhone: emergenciaTelefone,
    address: v.endereco,
    birthDate: v.nascimento ? new Date(`${v.nascimento}T00:00:00Z`) : null,
    crm,
    crmState: crm ? v.crmUf : null,
    cpf,
    rg,
  };
  const atual = await db.user.findUnique({
    where: { id: alvoId },
    select: {
      name: true,
      phone: true,
      emergencyName: true,
      emergencyPhone: true,
      address: true,
      birthDate: true,
      crm: true,
      crmState: true,
      cpf: true,
      rg: true,
    },
  });
  const ROTULOS: Record<keyof typeof novo, string> = {
    name: "nome",
    phone: "telefone",
    emergencyName: "contato de emergência",
    emergencyPhone: "contato de emergência",
    address: "endereço",
    birthDate: "data de nascimento",
    crm: "CRM",
    crmState: "CRM",
    cpf: "CPF",
    rg: "RG",
  };
  if (!atual) return { erro: "Usuário não encontrado." };
  const campos = [...new Set((Object.keys(novo) as (keyof typeof novo)[]).filter((k) => igual(novo[k], atual[k]) === false).map((k) => ROTULOS[k]))];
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
