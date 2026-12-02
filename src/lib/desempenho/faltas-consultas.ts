import "server-only";
import { db } from "@/lib/db";
import { listarResidentes } from "@/lib/escala/consultas";
import { totaisPorResidente, type TotaisResidente } from "@/lib/desempenho/faltas";
import { anoDaCasa, type AnoResidente } from "@/lib/virada-ano";

/** Registros aguardando a apreciação da coordenação (aviso no menu e no Início). */
export function contarPendentesFaltas(): Promise<number> {
  return db.attendanceRecord.count({ where: { status: "PENDING" } });
}

export type LinhaQuadro = { id: string; nome: string; ano: AnoResidente; totais: TotaisResidente };

/** Quadro: todos os residentes ativos (egressos ficam de fora), com os totais do ano escolhido. */
export async function carregarQuadro(ano?: AnoResidente): Promise<LinhaQuadro[]> {
  // Externos (ano "E") ficam fora de Faltas e Atrasos.
  const residentes = (await listarResidentes()).flatMap((r) => {
    const ano = anoDaCasa(r.ano);
    return ano ? [{ ...r, ano }] : [];
  });
  const registros = await db.attendanceRecord.findMany({
    where: {
      status: "ACCEPTED",
      justified: false,
      residentId: { in: residentes.map((r) => r.id) },
      ...(ano ? { residentYear: ano } : {}),
    },
    select: { residentId: true, kind: true, status: true, justified: true, residentYear: true, lateMinutes: true },
  });
  const totais = totaisPorResidente(
    registros.map((x) => ({ ...x, residentYear: anoDaCasa(x.residentYear) ?? "R1" })),
    ano,
  );
  return residentes.map((r) => ({
    id: r.id,
    nome: r.nome,
    ano: r.ano,
    totais: totais.get(r.id) ?? { faltas: 0, atrasos: 0, minutosAtraso: 0 },
  }));
}

/** Campos mostrados nas listas de registros. */
export const SELECAO_REGISTRO = {
  id: true,
  kind: true,
  status: true,
  justified: true,
  occurredOn: true,
  residentYear: true,
  expectedMinute: true,
  arrivalMinute: true,
  lateMinutes: true,
  comment: true,
  rejectionReason: true,
  reporterId: true,
  createdAt: true,
  reviewedAt: true,
  resident: { select: { id: true, name: true } },
  reporter: { select: { name: true } },
  reviewedBy: { select: { name: true } },
} as const;
