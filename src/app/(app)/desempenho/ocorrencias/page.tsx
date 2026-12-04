import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Lock, Plus } from "lucide-react";
import { exigirUsuario } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { formatarData, formatarDiaCalendario, hojeBrasil } from "@/lib/datas";
import { podeFazer, ROTULO_PERFIL } from "@/lib/rbac/permissoes";
import {
  diasDecorridos,
  tempoMedioResposta,
  textoAguardando,
  tomAguardando,
  type SituacaoOcorrencia,
} from "@/lib/ocorrencias/regras";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { SeloOcorrencia } from "@/components/desempenho/selo-ocorrencia";
import { FaixaNumeros } from "@/components/ui/faixa-numeros";

export const metadata: Metadata = { title: "Ocorrências" };

const FILTROS: { valor: SituacaoOcorrencia | "todas"; rotulo: string }[] = [
  { valor: "OPEN", rotulo: "Aguardando resposta" },
  { valor: "ANSWERED", rotulo: "Respondidas" },
  { valor: "CANCELLED", rotulo: "Canceladas" },
  { valor: "todas", rotulo: "Todas" },
];

const COR_TOM = { normal: "text-ink", atencao: "text-warning", atraso: "text-danger" } as const;

export default async function Ocorrencias({ searchParams }: PageProps<"/desempenho/ocorrencias">) {
  const usuario = await exigirUsuario();
  const coordenacao = podeFazer(usuario.perfil, "ocorrencia.responder");
  const envia = podeFazer(usuario.perfil, "ocorrencia.enviar");
  if (!coordenacao && !envia) redirect("/?acesso=negado");

  const filtros = await searchParams;
  const filtro = FILTROS.find((f) => f.valor === filtros.situacao)?.valor ?? (coordenacao ? "OPEN" : "todas");
  const agora = new Date();
  const anoAtual = Number(hojeBrasil().slice(0, 4));
  const inicioAno = new Date(Date.UTC(anoAtual, 0, 1));

  // Sigilo: quem envia vê só as próprias; a coordenação vê todas. A pessoa envolvida não vê nada.
  const [ocorrencias, contagem, respondidasAno] = await Promise.all([
    db.occurrence.findMany({
      where: {
        ...(coordenacao ? {} : { reporterId: usuario.id }),
        ...(filtro === "todas" ? {} : { status: filtro }),
      },
      orderBy: { createdAt: filtro === "OPEN" ? "asc" : "desc" },
      select: {
        id: true,
        protocol: true,
        status: true,
        occurredOn: true,
        createdAt: true,
        respondedAt: true,
        anonymous: true,
        reporter: { select: { name: true, role: true, residentProfile: { select: { year: true } } } },
        involved: { select: { name: true, role: true, residentProfile: { select: { year: true } } } },
      },
    }),
    coordenacao ? db.occurrence.groupBy({ by: ["status"], _count: { _all: true } }) : Promise.resolve([]),
    coordenacao
      ? db.occurrence.findMany({
          where: { status: "ANSWERED", respondedAt: { gte: inicioAno } },
          select: { createdAt: true, respondedAt: true },
        })
      : Promise.resolve([]),
  ]);
  const total = (s: SituacaoOcorrencia) => contagem.find((c) => c.status === s)?._count._all ?? 0;
  const media = tempoMedioResposta(respondidasAno.map((r) => ({ enviada: r.createdAt, respondida: r.respondedAt! })));
  const papel = (p: { role: keyof typeof ROTULO_PERFIL; residentProfile: { year: string } | null }) =>
    p.residentProfile ? `${ROTULO_PERFIL[p.role]} ${p.residentProfile.year}` : ROTULO_PERFIL[p.role];

  return (
    <>
      <CabecalhoPagina
        titulo="Ocorrências"
        descricao={
          coordenacao
            ? "Relatos de residentes e preceptores. Cada ocorrência recebe uma única resposta da coordenação, que a fecha."
            : "Relate um ocorrido à coordenação. Só você e a coordenação veem a ocorrência; a pessoa envolvida não é informada."
        }
        acoes={
          envia && (
            <Link
              href="/desempenho/ocorrencias/nova"
              className="inline-flex items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-card hover:bg-navy/90"
            >
              <Plus size={16} aria-hidden="true" />
              Nova ocorrência
            </Link>
          )
        }
      />

      {coordenacao && (
        <FaixaNumeros
          colunas={3}
          itens={[
            { rotulo: "aguardando resposta", valor: total("OPEN"), tom: total("OPEN") ? "atencao" : "normal" },
            { rotulo: `tempo médio de resposta em ${anoAtual}`, valor: media === null ? "—" : `${media} dia${media === 1 ? "" : "s"}` },
            { rotulo: `respondidas em ${anoAtual}`, valor: respondidasAno.length },
          ]}
        />
      )}

      <p className="mb-4 inline-flex items-center gap-2 text-xs text-ink-secondary">
        <Lock size={14} className="text-petrol" aria-hidden="true" />
        Sigiloso: visível só para quem enviou e para a coordenação.
      </p>

      <nav aria-label="Filtrar ocorrências" className="mb-4 flex flex-wrap gap-2">
        {FILTROS.map((f) => (
          <Link
            key={f.valor}
            href={`/desempenho/ocorrencias?situacao=${f.valor}`}
            aria-current={f.valor === filtro ? "page" : undefined}
            className={`inline-flex min-h-9 items-center rounded-full border px-3.5 text-sm font-medium ${
              f.valor === filtro ? "border-navy bg-navy font-semibold text-white" : "border-line bg-surface text-ink-secondary hover:bg-bg"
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
        <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[48rem] border-collapse text-left text-[13px]">
              <caption className="sr-only">Ocorrências</caption>
              <thead className="bg-bg/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  {["Protocolo", "Pessoa envolvida", ...(coordenacao ? ["Enviada por"] : []), "Ocorrido em", "Aguardando", "Situação"].map((h) => (
                    <th key={h} scope="col" className="border-b border-line px-5 py-2.5 font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ocorrencias.map((o) => {
                  const dias = diasDecorridos(o.createdAt, o.respondedAt ?? agora);
                  const tom = o.status === "OPEN" ? tomAguardando(dias) : "normal";
                  return (
                    <tr key={o.id} className="align-middle hover:bg-bg/40 [&>td]:border-b [&>td]:border-line [&:last-child>td]:border-0">
                      <td className="px-5 py-3">
                        <Link href={`/desempenho/ocorrencias/${o.id}`} className="font-bold tabular-nums text-navy hover:underline">
                          {o.protocol}
                        </Link>
                        <span className="block text-xs text-ink-muted">enviada em {formatarData(o.createdAt)}</span>
                      </td>
                      <td className="px-5 py-3">
                        {o.involved ? (
                          <>
                            <span className="block text-ink">{o.involved.name}</span>
                            <span className="block text-xs text-ink-muted">{papel(o.involved)}</span>
                          </>
                        ) : (
                          <span className="block text-ink-muted">Nenhuma</span>
                        )}
                      </td>
                      {coordenacao && (
                        <td className="px-5 py-3">
                          {o.anonymous ? (
                            <span className="block font-medium text-ink-secondary">Anônima</span>
                          ) : (
                            <>
                              <span className="block text-ink">{o.reporter.name}</span>
                              <span className="block text-xs text-ink-muted">{papel(o.reporter)}</span>
                            </>
                          )}
                        </td>
                      )}
                      <td className="whitespace-nowrap px-5 py-3 tabular-nums text-ink-secondary">{formatarDiaCalendario(o.occurredOn)}</td>
                      <td className="whitespace-nowrap px-5 py-3">
                        {o.status === "OPEN" ? (
                          <span className={`font-semibold tabular-nums ${COR_TOM[tom]}`}>{textoAguardando(dias)}</span>
                        ) : o.status === "ANSWERED" ? (
                          <span className="text-xs text-ink-muted">respondida em {dias} dia{dias === 1 ? "" : "s"}</span>
                        ) : (
                          <span className="text-xs text-ink-muted">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <SeloOcorrencia situacao={o.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
