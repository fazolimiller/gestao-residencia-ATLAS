import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight, Lock, Plus } from "lucide-react";
import { exigirUsuario } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { formatarData, formatarDiaCalendario } from "@/lib/datas";
import { podeFazer, ROTULO_PERFIL } from "@/lib/rbac/permissoes";
import type { SituacaoOcorrencia } from "@/lib/ocorrencias/regras";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { SeloOcorrencia } from "@/components/desempenho/selo-ocorrencia";

export const metadata: Metadata = { title: "Ocorrências" };

const FILTROS: { valor: SituacaoOcorrencia | "todas"; rotulo: string }[] = [
  { valor: "OPEN", rotulo: "Aguardando resposta" },
  { valor: "ANSWERED", rotulo: "Respondidas" },
  { valor: "CANCELLED", rotulo: "Canceladas" },
  { valor: "todas", rotulo: "Todas" },
];

export default async function Ocorrencias({ searchParams }: PageProps<"/desempenho/ocorrencias">) {
  const usuario = await exigirUsuario();
  const coordenacao = podeFazer(usuario.perfil, "ocorrencia.responder");
  const envia = podeFazer(usuario.perfil, "ocorrencia.enviar");
  if (!coordenacao && !envia) redirect("/?acesso=negado");

  const filtros = await searchParams;
  const filtro = FILTROS.find((f) => f.valor === filtros.situacao)?.valor ?? (coordenacao ? "OPEN" : "todas");

  // Sigilo: quem envia vê só as próprias; a coordenação vê todas. A pessoa envolvida não vê nada.
  const ocorrencias = await db.occurrence.findMany({
    where: {
      ...(coordenacao ? {} : { reporterId: usuario.id }),
      ...(filtro === "todas" ? {} : { status: filtro }),
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      protocol: true,
      status: true,
      occurredOn: true,
      createdAt: true,
      reporter: { select: { name: true, role: true } },
      involved: { select: { name: true } },
    },
  });
  const contagem = coordenacao
    ? await db.occurrence.groupBy({ by: ["status"], _count: { _all: true } })
    : [];
  const total = (s: SituacaoOcorrencia) => contagem.find((c) => c.status === s)?._count._all ?? 0;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <CabecalhoPagina
          titulo="Ocorrências"
          descricao={
            coordenacao
              ? "Ocorrências relatadas por residentes e preceptores. Cada uma recebe uma única resposta da coordenação, que a fecha."
              : "Relate um ocorrido à coordenação. Só você e a coordenação veem a ocorrência; a pessoa envolvida não é informada."
          }
        />
        {envia && (
          <Link
            href="/desempenho/ocorrencias/nova"
            className="inline-flex items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-card hover:bg-navy/90"
          >
            <Plus size={16} aria-hidden="true" />
            Nova ocorrência
          </Link>
        )}
      </div>

      <p className="mb-5 inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink-secondary">
        <Lock size={14} className="text-petrol" aria-hidden="true" />
        Sigiloso: visível só para quem enviou e para a coordenação.
      </p>

      <nav aria-label="Filtrar ocorrências" className="mb-4 flex flex-wrap gap-1.5">
        {FILTROS.map((f) => (
          <Link
            key={f.valor}
            href={`/desempenho/ocorrencias?situacao=${f.valor}`}
            aria-current={f.valor === filtro ? "page" : undefined}
            className={`rounded-lg px-3 py-1.5 text-sm ${
              f.valor === filtro
                ? "bg-navy font-semibold text-white"
                : "border border-line bg-surface text-ink-secondary hover:border-petrol/40 hover:text-navy"
            }`}
          >
            {f.rotulo}
            {coordenacao && f.valor !== "todas" && ` (${total(f.valor)})`}
          </Link>
        ))}
      </nav>

      {ocorrencias.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-ink-muted">
          Nenhuma ocorrência {filtro === "todas" ? "" : `com a situação "${FILTROS.find((f) => f.valor === filtro)?.rotulo}"`}.
        </p>
      ) : (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-surface shadow-card">
          {ocorrencias.map((o) => (
            <li key={o.id}>
              <Link
                href={`/desempenho/ocorrencias/${o.id}`}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm hover:bg-bg"
              >
                <span className="min-w-0">
                  <span className="font-semibold text-navy">{o.protocol}</span>
                  <span className="text-ink-secondary"> · envolvido: {o.involved.name}</span>
                  <span className="block text-xs text-ink-muted">
                    Ocorrido em {formatarDiaCalendario(o.occurredOn)} · enviada em {formatarData(o.createdAt)}
                    {coordenacao && ` · por ${o.reporter.name} (${ROTULO_PERFIL[o.reporter.role]})`}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <SeloOcorrencia situacao={o.status} />
                  <ChevronRight size={16} className="text-ink-muted" aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
