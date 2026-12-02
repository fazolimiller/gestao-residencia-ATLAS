import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { anoDaCasa } from "@/lib/virada-ano";
import { formatarData } from "@/lib/datas";
import { podeFazer } from "@/lib/rbac/permissoes";
import { formatarDuracao, podeEditarRegistro, podeExcluirRegistro, ROTULO_TIPO, totaisPorResidente } from "@/lib/desempenho/faltas";
import { SELECAO_REGISTRO } from "@/lib/desempenho/faltas-consultas";
import type { AnoResidente } from "@/lib/virada-ano";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { FaixaNumeros } from "@/components/ui/faixa-numeros";
import { Segmentado } from "@/components/ui/segmentado";
import { EtiquetaAno } from "@/components/escala/etiqueta-ano";
import {
  BASE_FALTAS,
  dataDoRegistro,
  HorariosAtraso,
  SeloJustificativa,
  TipoRegistroRotulo,
} from "@/components/desempenho/faltas";
import { ExcluirRegistro } from "./excluir";

export const metadata: Metadata = { title: "Faltas e atrasos do residente" };

const ANOS: AnoResidente[] = ["R1", "R2", "R3"];

/** Todos os registros aceitos de um residente ativo, inclusive os justificados (que não contam). */
export default async function FaltasDoResidente({ params, searchParams }: PageProps<"/desempenho/faltas-atrasos/residente/[id]">) {
  const { id } = await params;
  const { ano: anoParam, registrado, editado } = await searchParams;
  const usuario = await exigirPermissao("faltas.registrar");
  const coordenacao = podeFazer(usuario.perfil, "faltas.apreciar");
  const ano = ANOS.find((a) => a === anoParam);

  // Só residentes ativos: egressos saem do quadro e não são consultados aqui.
  const residente = await db.residentProfile.findFirst({
    where: { userId: id, user: { active: true, role: "RESIDENT" } },
    select: { year: true, user: { select: { name: true } } },
  });
  if (!residente) notFound();

  const registros = await db.attendanceRecord.findMany({
    where: { residentId: id, status: "ACCEPTED", ...(ano ? { residentYear: ano } : {}) },
    orderBy: [{ occurredOn: "desc" }, { createdAt: "desc" }],
    select: SELECAO_REGISTRO,
  });
  const totais = totaisPorResidente(registros.map((r) => ({ ...r, residentId: id, residentYear: anoDaCasa(r.residentYear) ?? "R1" }))).get(id) ?? { faltas: 0, atrasos: 0, minutosAtraso: 0 };
  const justificados = registros.filter((r) => r.justified).length;
  const quem = { id: usuario.id, coordenacao };
  const base = `${BASE_FALTAS}/residente/${id}`;

  return (
    <>
      <Link href={`${BASE_FALTAS}${ano ? `?ano=${ano}` : ""}`} className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-secondary hover:text-navy">
        <ArrowLeft size={16} aria-hidden="true" />
        Faltas e Atrasos
      </Link>
      <CabecalhoPagina
        titulo={residente.user.name}
        descricao={`Residente ${residente.year}. Registros aceitos pela coordenação; os justificados aparecem aqui, mas não entram na contagem.`}
      />

      {(registrado || editado) && (
        <p role="status" className="mb-4 rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm text-success">
          {registrado ? "Registro incluído." : "Registro atualizado."}
        </p>
      )}

      <Segmentado
        rotulo="Filtrar pelo ano da residência"
        className="mb-4"
        opcoes={[
          { chave: "todos", href: base, rotulo: "Todos os anos", ativo: !ano },
          ...ANOS.map((a) => ({ chave: a, href: `${base}?ano=${a}`, rotulo: `Como ${a}`, ativo: ano === a })),
        ]}
      />

      <FaixaNumeros
        colunas={4}
        itens={[
          { rotulo: "faltas injustificadas", valor: totais.faltas, tom: totais.faltas ? "perigo" : "normal" },
          { rotulo: "atrasos injustificados", valor: totais.atrasos, tom: totais.atrasos ? "atencao" : "normal" },
          { rotulo: "tempo total de atraso", valor: formatarDuracao(totais.minutosAtraso) },
          { rotulo: "justificados (não contam)", valor: justificados },
        ]}
      />

      {registros.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-ink-muted">
          Nenhuma falta ou atraso registrado{ano ? ` enquanto ${ano}` : ""}.
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[48rem] border-collapse text-left text-[13px]">
              <caption className="sr-only">Faltas e atrasos de {residente.user.name}</caption>
              <thead className="bg-bg/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  {["Data", "Ano", "Ocorrência", "Justificativa", "Registrado por", ...(coordenacao ? [""] : [])].map((h, i) => (
                    <th key={i} scope="col" className="relative border-b border-line px-5 py-2.5 font-semibold">
                      {h || <span className="sr-only">Ações</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {registros.map((r) => (
                  <tr
                    key={r.id}
                    className={`align-top hover:bg-bg/40 [&>td]:border-b [&>td]:border-line [&:last-child>td]:border-0 ${r.justified ? "text-ink-secondary" : ""}`}
                  >
                    <td className="whitespace-nowrap px-5 py-3 tabular-nums">{dataDoRegistro(r.occurredOn)}</td>
                    <td className="px-5 py-3">
                      <EtiquetaAno ano={r.residentYear} />
                    </td>
                    <td className="px-5 py-3">
                      <span className="flex flex-col gap-1">
                        <TipoRegistroRotulo tipo={r.kind} />
                        <HorariosAtraso previsto={r.expectedMinute} chegada={r.arrivalMinute} atraso={r.lateMinutes} />
                        {r.comment && <span className="max-w-sm whitespace-pre-line text-xs text-ink-secondary">{r.comment}</span>}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      {r.justified !== null && <SeloJustificativa justificada={r.justified} tipo={r.kind} />}
                    </td>
                    <td className="px-5 py-3">
                      <span className="block text-ink">{r.reporter.name}</span>
                      <span className="block text-xs text-ink-muted">em {formatarData(r.createdAt)}</span>
                    </td>
                    {coordenacao && (
                      <td className="px-5 py-3">
                        <span className="flex justify-end gap-2">
                          {podeEditarRegistro(quem, r) && (
                            <Link
                              href={`${BASE_FALTAS}/${r.id}/editar`}
                              className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-ink-secondary hover:bg-bg"
                            >
                              Editar
                            </Link>
                          )}
                          {podeExcluirRegistro(quem, r) && (
                            <ExcluirRegistro id={r.id} descricao={`O registro de ${ROTULO_TIPO[r.kind].toLowerCase()} de ${dataDoRegistro(r.occurredOn)}`} />
                          )}
                        </span>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
