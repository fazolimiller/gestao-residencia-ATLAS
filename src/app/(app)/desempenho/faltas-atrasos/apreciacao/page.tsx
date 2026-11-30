import type { Metadata } from "next";
import { CheckCircle2 } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { formatarData } from "@/lib/datas";
import { diasDecorridos, textoAguardando } from "@/lib/ocorrencias/regras";
import { SELECAO_REGISTRO } from "@/lib/desempenho/faltas-consultas";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { EtiquetaAno } from "@/components/escala/etiqueta-ano";
import {
  AbasFaltas,
  BASE_FALTAS,
  BotaoRegistrar,
  dataDoRegistro,
  HorariosAtraso,
  TipoRegistroRotulo,
} from "@/components/desempenho/faltas";
import { Apreciar } from "./apreciar";

export const metadata: Metadata = { title: "Apreciação · Faltas e Atrasos" };

/** Fila da coordenação: registros dos preceptores aguardando apreciação, do mais antigo ao mais novo. */
export default async function Apreciacao() {
  await exigirPermissao("faltas.apreciar");
  const pendentes = await db.attendanceRecord.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
    select: SELECAO_REGISTRO,
  });
  const agora = new Date();

  return (
    <>
      <CabecalhoPagina
        titulo="Faltas e Atrasos"
        descricao="Registros dos preceptores aguardando a sua apreciação. Aceitos como injustificados entram na contagem do quadro; justificados ficam só como registro."
        acoes={<BotaoRegistrar />}
      />
      <AbasFaltas atual="apreciacao" coordenacao pendentes={pendentes.length} />

      {pendentes.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line p-10 text-center">
          <CheckCircle2 size={28} strokeWidth={1.5} className="text-success" aria-hidden="true" />
          <p className="text-sm font-medium text-navy">Nada aguardando apreciação.</p>
          <p className="text-xs text-ink-muted">Quando um preceptor registrar uma falta ou um atraso, ele aparece aqui.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {pendentes.map((r) => (
            <li key={r.id} className="rounded-2xl border border-line bg-surface p-5 shadow-card">
              <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-base font-semibold text-navy">
                    <EtiquetaAno ano={r.residentYear} />
                    {r.resident.name}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <TipoRegistroRotulo tipo={r.kind} />
                    <span className="tabular-nums text-ink-secondary">{dataDoRegistro(r.occurredOn)}</span>
                    <HorariosAtraso previsto={r.expectedMinute} chegada={r.arrivalMinute} atraso={r.lateMinutes} />
                  </p>
                </div>
                <p className="text-right text-xs text-ink-muted">
                  Registrado por <span className="font-medium text-ink-secondary">{r.reporter.name}</span>
                  <span className="block">
                    em {formatarData(r.createdAt)} · {textoAguardando(diasDecorridos(r.createdAt, agora))}
                  </span>
                </p>
              </div>
              {r.comment && (
                <blockquote className="mt-3 whitespace-pre-line rounded-lg border-l-2 border-petrol bg-bg/60 px-3 py-2 text-sm text-ink-secondary">
                  {r.comment}
                </blockquote>
              )}
              <div className="mt-4 border-t border-line pt-4">
                <Apreciar id={r.id} tipo={r.kind} nome={r.resident.name} editarHref={`${BASE_FALTAS}/${r.id}/editar`} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
