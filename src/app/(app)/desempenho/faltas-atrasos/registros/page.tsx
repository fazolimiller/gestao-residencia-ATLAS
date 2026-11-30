import type { Metadata } from "next";
import Link from "next/link";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { formatarData } from "@/lib/datas";
import { podeFazer } from "@/lib/rbac/permissoes";
import { podeCancelarRegistro, podeEditarRegistro, type SituacaoRegistro } from "@/lib/desempenho/faltas";
import { contarPendentesFaltas, SELECAO_REGISTRO } from "@/lib/desempenho/faltas-consultas";
import { cancelarFaltaOuAtraso } from "@/server/faltas-acoes";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { EtiquetaAno } from "@/components/escala/etiqueta-ano";
import {
  AbasFaltas,
  BASE_FALTAS,
  BotaoRegistrar,
  dataDoRegistro,
  HorariosAtraso,
  SeloJustificativa,
  SeloSituacaoRegistro,
  TipoRegistroRotulo,
} from "@/components/desempenho/faltas";

export const metadata: Metadata = { title: "Registros · Faltas e Atrasos" };

const FILTROS: { valor: SituacaoRegistro | "todos"; rotulo: string }[] = [
  { valor: "todos", rotulo: "Todos" },
  { valor: "PENDING", rotulo: "Aguardando" },
  { valor: "ACCEPTED", rotulo: "Aceitos" },
  { valor: "REJECTED", rotulo: "Recusados" },
  { valor: "CANCELLED", rotulo: "Cancelados" },
];

const LIMITE = 200;

/** Registros: o preceptor vê os que fez (e o motivo das recusas); a coordenação vê todos. */
export default async function Registros({ searchParams }: PageProps<"/desempenho/faltas-atrasos/registros">) {
  const usuario = await exigirPermissao("faltas.registrar");
  const coordenacao = podeFazer(usuario.perfil, "faltas.apreciar");
  const { situacao, registrado, editado } = await searchParams;
  const filtro = FILTROS.find((f) => f.valor === situacao)?.valor ?? "todos";

  const [registros, pendentes] = await Promise.all([
    db.attendanceRecord.findMany({
      where: {
        ...(coordenacao ? {} : { reporterId: usuario.id }),
        ...(filtro === "todos" ? {} : { status: filtro }),
      },
      orderBy: [{ occurredOn: "desc" }, { createdAt: "desc" }],
      take: LIMITE,
      select: SELECAO_REGISTRO,
    }),
    coordenacao ? contarPendentesFaltas() : Promise.resolve(0),
  ]);
  const quem = { id: usuario.id, coordenacao };

  return (
    <>
      <CabecalhoPagina
        titulo="Faltas e Atrasos"
        descricao={
          coordenacao
            ? "Todos os registros, de todas as situações."
            : "Os registros que você fez. Enquanto aguardam a apreciação, você pode editá-los ou cancelá-los."
        }
        acoes={<BotaoRegistrar />}
      />
      <AbasFaltas atual="registros" coordenacao={coordenacao} pendentes={pendentes} />

      {(registrado || editado) && (
        <p role="status" className="mb-4 rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm text-success">
          {registrado ? "Registro enviado à coordenação para apreciação." : "Registro atualizado."}
        </p>
      )}

      <nav aria-label="Filtrar registros" className="mb-4 flex flex-wrap gap-2">
        {FILTROS.map((f) => (
          <Link
            key={f.valor}
            href={`${BASE_FALTAS}/registros?situacao=${f.valor}`}
            aria-current={f.valor === filtro ? "page" : undefined}
            className={`inline-flex min-h-9 items-center rounded-full border px-3.5 text-sm font-medium ${
              f.valor === filtro ? "border-navy bg-navy font-semibold text-white" : "border-line bg-surface text-ink-secondary hover:bg-bg"
            }`}
          >
            {f.rotulo}
          </Link>
        ))}
      </nav>

      {registros.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-ink-muted">
          {filtro === "todos" ? "Nenhum registro ainda." : `Nenhum registro com a situação "${FILTROS.find((f) => f.valor === filtro)?.rotulo}".`}
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[52rem] border-collapse text-left text-[13px]">
              <caption className="sr-only">Registros de faltas e atrasos</caption>
              <thead className="bg-bg/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  {["Data", "Residente", "Ocorrência", ...(coordenacao ? ["Registrado por"] : []), "Situação", ""].map((h, i) => (
                    <th key={i} scope="col" className="relative border-b border-line px-5 py-2.5 font-semibold">
                      {h || <span className="sr-only">Ações</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {registros.map((r) => (
                  <tr key={r.id} className="align-top hover:bg-bg/40 [&>td]:border-b [&>td]:border-line [&:last-child>td]:border-0">
                    <td className="whitespace-nowrap px-5 py-3 tabular-nums text-ink">{dataDoRegistro(r.occurredOn)}</td>
                    <td className="px-5 py-3">
                      <span className="inline-flex items-center gap-2 text-ink">
                        <EtiquetaAno ano={r.residentYear} />
                        {r.resident.name}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span className="flex flex-col gap-1">
                        <TipoRegistroRotulo tipo={r.kind} />
                        <HorariosAtraso previsto={r.expectedMinute} chegada={r.arrivalMinute} atraso={r.lateMinutes} />
                        {r.comment && <span className="max-w-xs whitespace-pre-line text-xs text-ink-secondary">{r.comment}</span>}
                      </span>
                    </td>
                    {coordenacao && (
                      <td className="px-5 py-3">
                        <span className="block text-ink">{r.reporter.name}</span>
                        <span className="block text-xs text-ink-muted">em {formatarData(r.createdAt)}</span>
                      </td>
                    )}
                    <td className="px-5 py-3">
                      <span className="flex flex-col items-start gap-1">
                        <SeloSituacaoRegistro situacao={r.status} />
                        {r.status === "ACCEPTED" && r.justified !== null && <SeloJustificativa justificada={r.justified} tipo={r.kind} />}
                        {r.status === "REJECTED" && r.rejectionReason && (
                          <span className="max-w-xs text-xs text-ink-secondary">
                            <span className="font-medium">Motivo:</span> {r.rejectionReason}
                          </span>
                        )}
                        {r.reviewedBy && r.reviewedAt && (
                          <span className="text-xs text-ink-muted">
                            por {r.reviewedBy.name} em {formatarData(r.reviewedAt)}
                          </span>
                        )}
                      </span>
                    </td>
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
                        {podeCancelarRegistro(quem, r) && (
                          <BotaoAcao
                            acao={cancelarFaltaOuAtraso.bind(null, r.id)}
                            rotulo="Cancelar registro"
                            tituloConfirmacao="Cancelar este registro?"
                            confirmacao="O registro sai da apreciação da coordenação e não entra no quadro. Não é possível desfazer."
                            perigo
                            variante="discreto"
                          />
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {registros.length === LIMITE && (
        <p className="mt-3 text-xs text-ink-muted">Mostrando os {LIMITE} registros mais recentes. Use os filtros para refinar.</p>
      )}
    </>
  );
}
