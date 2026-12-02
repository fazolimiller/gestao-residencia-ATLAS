"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirPermissao } from "@/lib/auth/sessao";
import { registrarAuditoria } from "@/lib/audit";
import { db } from "@/lib/db";
import { hojeBrasil, isoParaBr, paraDiaCalendario } from "@/lib/datas";
import { podeFazer } from "@/lib/rbac/permissoes";
import { anoDaCasa } from "@/lib/virada-ano";
import { idsPorPerfil, notificar } from "@/lib/notificacoes";
import {
  anoNaData,
  podeCancelarRegistro,
  podeEditarRegistro,
  podeExcluirRegistro,
  ROTULO_TIPO,
  validarMotivo,
  validarRegistro,
  type DadosRegistro,
} from "@/lib/desempenho/faltas";

export type EstadoFaltas = { erro?: string; ok?: string };

const BASE = "/desempenho/faltas-atrasos";

function revalidar() {
  revalidatePath(BASE, "layout");
  revalidatePath("/", "layout");
}

const texto = (dados: FormData, campo: string) => {
  const v = dados.get(campo);
  return typeof v === "string" ? v : "";
};

function lerFormulario(dados: FormData) {
  return {
    residenteId: texto(dados, "residente"),
    tipo: texto(dados, "tipo"),
    data: texto(dados, "data"),
    previsto: texto(dados, "previsto"),
    chegada: texto(dados, "chegada"),
    comentario: texto(dados, "comentario"),
    justificada: texto(dados, "justificada"),
  };
}

/** Residente ativo e o ano que ele tinha na data do ocorrido. Egressos e inativos não entram. */
async function anoDoResidente(d: DadosRegistro, hoje: string) {
  const perfil = await db.residentProfile.findFirst({
    where: { userId: d.residenteId, user: { active: true, role: "RESIDENT" } },
    select: { year: true },
  });
  if (!perfil) return { erro: "Escolha um residente ativo." } as const;
  const anoCadastro = anoDaCasa(perfil.year);
  if (!anoCadastro) return { erro: "Residentes externos não entram em Faltas e Atrasos." } as const;
  const ano = anoNaData(anoCadastro, hoje, d.data);
  if (!ano) return { erro: "A data é anterior ao início da residência deste residente." } as const;
  return { ano } as const;
}

const camposDoRegistro = (d: DadosRegistro) => ({
  residentId: d.residenteId,
  kind: d.tipo,
  occurredOn: paraDiaCalendario(d.data)!,
  expectedMinute: d.previsto,
  arrivalMinute: d.chegada,
  lateMinutes: d.atraso,
  comment: d.comentario,
});

/** Preceptor ou coordenação registra uma falta ou um atraso. O do preceptor fica pendente. */
export async function registrarFaltaOuAtraso(_: EstadoFaltas, dados: FormData): Promise<EstadoFaltas> {
  const autor = await exigirPermissao("faltas.registrar");
  const coordenacao = podeFazer(autor.perfil, "faltas.apreciar");
  const hoje = hojeBrasil();

  const lido = validarRegistro(lerFormulario(dados), hoje, coordenacao);
  if ("erro" in lido) return { erro: lido.erro };
  const ano = await anoDoResidente(lido.ok, hoje);
  if ("erro" in ano) return { erro: ano.erro };

  const criado = await db.attendanceRecord.create({
    data: {
      ...camposDoRegistro(lido.ok),
      residentYear: ano.ano,
      reporterId: autor.id,
      ...(coordenacao
        ? { status: "ACCEPTED", justified: lido.ok.justificada, reviewedById: autor.id, reviewedAt: new Date() }
        : { status: "PENDING" }),
    },
    select: { id: true },
  });

  if (coordenacao) {
    await registrarAuditoria({
      atorId: autor.id,
      acao: "faltas.registrado",
      entidade: "attendance_record",
      entidadeId: criado.id,
      resumo: { residenteId: lido.ok.residenteId, tipo: lido.ok.tipo, data: lido.ok.data, justificada: lido.ok.justificada },
    });
  } else {
    // A coordenação é avisada sem o nome do residente (o detalhe fica na Apreciação).
    await notificar(await idsPorPerfil(["COORDINATOR"]), {
      tipo: "ATTENDANCE_PENDING",
      mensagem: `Novo registro de ${ROTULO_TIPO[lido.ok.tipo].toLowerCase()} aguardando apreciação.`,
      link: `${BASE}/apreciacao`,
    });
  }
  revalidar();
  redirect(coordenacao ? `${BASE}/residente/${lido.ok.residenteId}?registrado=1` : `${BASE}/registros?registrado=1`);
}

/**
 * Edita um registro. O preceptor, o próprio enquanto pendente; a coordenação, pendentes e aceitos.
 * No aceito, a coordenação informa de novo se é justificado e o motivo da alteração (vai para a auditoria).
 */
export async function editarFaltaOuAtraso(id: string, _: EstadoFaltas, dados: FormData): Promise<EstadoFaltas> {
  const autor = await exigirPermissao("faltas.registrar");
  const coordenacao = podeFazer(autor.perfil, "faltas.apreciar");
  const registro = await db.attendanceRecord.findUnique({
    where: { id },
    select: { reporterId: true, status: true, residentId: true, kind: true, occurredOn: true, lateMinutes: true, justified: true },
  });
  if (!registro || !podeEditarRegistro({ id: autor.id, coordenacao }, registro)) {
    return { erro: "Este registro não pode mais ser editado." };
  }
  const aceito = registro.status === "ACCEPTED";
  const hoje = hojeBrasil();

  const lido = validarRegistro(lerFormulario(dados), hoje, aceito);
  if ("erro" in lido) return { erro: lido.erro };
  let motivo: string | null = null;
  if (aceito) {
    const m = validarMotivo(texto(dados, "motivo"), "o motivo da alteração");
    if ("erro" in m) return { erro: m.erro };
    motivo = m.ok;
  }
  const ano = await anoDoResidente(lido.ok, hoje);
  if ("erro" in ano) return { erro: ano.erro };

  // Só grava se a situação não mudou desde que a tela foi aberta (ex.: apreciado nesse meio-tempo).
  const r = await db.attendanceRecord.updateMany({
    where: { id, status: registro.status },
    data: { ...camposDoRegistro(lido.ok), residentYear: ano.ano, ...(aceito ? { justified: lido.ok.justificada } : {}) },
  });
  if (r.count === 0) return { erro: "Este registro foi apreciado ou alterado enquanto você editava. Abra-o de novo." };

  if (coordenacao) {
    await registrarAuditoria({
      atorId: autor.id,
      acao: "faltas.editado",
      entidade: "attendance_record",
      entidadeId: id,
      resumo: {
        situacao: registro.status,
        antes: {
          residenteId: registro.residentId,
          tipo: registro.kind,
          data: registro.occurredOn.toISOString().slice(0, 10),
          minutos: registro.lateMinutes,
          justificada: registro.justified,
        },
        depois: { residenteId: lido.ok.residenteId, tipo: lido.ok.tipo, data: lido.ok.data, minutos: lido.ok.atraso, justificada: aceito ? lido.ok.justificada : null },
        ...(motivo ? { motivo } : {}),
      },
    });
  }
  revalidar();
  redirect(aceito ? `${BASE}/residente/${lido.ok.residenteId}?editado=1` : coordenacao ? `${BASE}/apreciacao` : `${BASE}/registros?editado=1`);
}

/** Quem registrou cancela, enquanto a coordenação não apreciou. */
export async function cancelarFaltaOuAtraso(id: string): Promise<EstadoFaltas> {
  const autor = await exigirPermissao("faltas.registrar");
  const registro = await db.attendanceRecord.findUnique({ where: { id }, select: { reporterId: true, status: true } });
  if (!registro || !podeCancelarRegistro({ id: autor.id, coordenacao: false }, registro)) {
    return { erro: "Só é possível cancelar um registro seu que ainda não foi apreciado." };
  }
  const r = await db.attendanceRecord.updateMany({ where: { id, status: "PENDING" }, data: { status: "CANCELLED" } });
  if (r.count === 0) return { erro: "Este registro já foi apreciado." };
  revalidar();
  return { ok: "Registro cancelado." };
}

export type Decisao = "INJUSTIFICADA" | "JUSTIFICADA" | "RECUSAR";

/** A coordenação aprecia um registro pendente: aceita (justificado ou não) ou recusa, com motivo. */
export async function apreciarFaltaOuAtraso(entrada: { id: string; decisao: Decisao; motivo?: string }): Promise<EstadoFaltas> {
  const coordenador = await exigirPermissao("faltas.apreciar");
  const { id, decisao } = entrada;
  if (decisao !== "INJUSTIFICADA" && decisao !== "JUSTIFICADA" && decisao !== "RECUSAR") return { erro: "Decisão inválida." };

  let motivo: string | null = null;
  if (decisao === "RECUSAR") {
    const m = validarMotivo(entrada.motivo ?? "", "o motivo da recusa");
    if ("erro" in m) return { erro: m.erro };
    motivo = m.ok;
  }

  const r = await db.attendanceRecord.updateMany({
    where: { id, status: "PENDING" },
    data:
      decisao === "RECUSAR"
        ? { status: "REJECTED", rejectionReason: motivo, reviewedById: coordenador.id, reviewedAt: new Date() }
        : { status: "ACCEPTED", justified: decisao === "JUSTIFICADA", reviewedById: coordenador.id, reviewedAt: new Date() },
  });
  if (r.count === 0) return { erro: "Este registro já foi apreciado ou cancelado." };

  const reg = await db.attendanceRecord.findUniqueOrThrow({ where: { id }, select: { reporterId: true, kind: true, occurredOn: true } });
  const quando = isoParaBr(reg.occurredOn.toISOString().slice(0, 10));
  await notificar([reg.reporterId], {
    tipo: "ATTENDANCE_REVIEWED",
    mensagem: `Seu registro de ${ROTULO_TIPO[reg.kind].toLowerCase()} de ${quando} foi ${decisao === "RECUSAR" ? "recusado" : "aceito"} pela coordenação.`,
    link: `${BASE}/registros`,
  });
  await registrarAuditoria({
    atorId: coordenador.id,
    acao: decisao === "RECUSAR" ? "faltas.recusado" : "faltas.aceito",
    entidade: "attendance_record",
    entidadeId: id,
    resumo: decisao === "RECUSAR" ? { motivo } : { justificada: decisao === "JUSTIFICADA" },
  });
  revalidar();
  return { ok: decisao === "RECUSAR" ? "Registro recusado." : "Registro aceito." };
}

/** A coordenação exclui um registro aceito, com motivo (o registro some; a auditoria guarda o resumo). */
export async function excluirFaltaOuAtraso(entrada: { id: string; motivo: string }): Promise<EstadoFaltas> {
  const coordenador = await exigirPermissao("faltas.apreciar");
  const m = validarMotivo(entrada.motivo, "o motivo da exclusão");
  if ("erro" in m) return { erro: m.erro };

  const registro = await db.attendanceRecord.findUnique({
    where: { id: entrada.id },
    select: { reporterId: true, status: true, residentId: true, kind: true, occurredOn: true, lateMinutes: true, justified: true },
  });
  if (!registro || !podeExcluirRegistro({ id: coordenador.id, coordenacao: true }, registro)) {
    return { erro: "Só é possível excluir um registro aceito." };
  }
  const r = await db.attendanceRecord.deleteMany({ where: { id: entrada.id, status: "ACCEPTED" } });
  if (r.count === 0) return { erro: "Este registro já foi excluído." };

  await registrarAuditoria({
    atorId: coordenador.id,
    acao: "faltas.excluido",
    entidade: "attendance_record",
    entidadeId: entrada.id,
    resumo: {
      residenteId: registro.residentId,
      registradoPor: registro.reporterId,
      tipo: registro.kind,
      data: registro.occurredOn.toISOString().slice(0, 10),
      minutos: registro.lateMinutes,
      justificada: registro.justified,
      motivo: m.ok,
    },
  });
  revalidar();
  return { ok: "Registro excluído." };
}
