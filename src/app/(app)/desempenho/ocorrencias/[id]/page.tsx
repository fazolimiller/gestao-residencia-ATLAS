import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText, Lock } from "lucide-react";
import { exigirUsuario } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { formatarData, formatarDiaCalendario } from "@/lib/datas";
import { formatarTamanho } from "@/lib/cientifico/arquivos";
import { diasDecorridos, podeVerOcorrencia, textoAguardando } from "@/lib/ocorrencias/regras";
import { podeFazer, ROTULO_PERFIL } from "@/lib/rbac/permissoes";
import { cancelarOcorrencia, identificarAutorOcorrencia } from "@/server/ocorrencias-acoes";
import { IdentificarAutor } from "@/components/desempenho/identificar-autor";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { SeloOcorrencia } from "@/components/desempenho/selo-ocorrencia";
import { FormularioResposta } from "./resposta";

export const metadata: Metadata = { title: "Ocorrência" };

export default async function DetalheOcorrencia({ params, searchParams }: PageProps<"/desempenho/ocorrencias/[id]">) {
  const usuario = await exigirUsuario();
  const coordenacao = podeFazer(usuario.perfil, "ocorrencia.responder");
  const { id } = await params;
  const { enviada } = await searchParams;

  const oc = await db.occurrence.findUnique({
    where: { id },
    include: {
      reporter: { select: { name: true, role: true } },
      involved: { select: { name: true, role: true, residentProfile: { select: { year: true } } } },
      respondedBy: { select: { name: true } },
      attachments: { select: { id: true, fileName: true, sizeBytes: true }, orderBy: { createdAt: "asc" } },
    },
  });
  // Quem não pode ver recebe "não encontrado" (não revela que a ocorrência existe).
  if (!oc || !podeVerOcorrencia({ id: usuario.id, coordenacao }, oc)) notFound();
  const ehAutor = oc.reporterId === usuario.id;
  const diasAguardando = diasDecorridos(oc.createdAt, new Date());

  const campo = (rotulo: string, valor: React.ReactNode) => (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{rotulo}</dt>
      <dd className="mt-0.5 text-sm text-ink">{valor}</dd>
    </div>
  );

  return (
    <>
      <Link
        href="/desempenho/ocorrencias"
        className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-secondary hover:text-navy"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Ocorrências
      </Link>
      <CabecalhoPagina
        titulo={`Ocorrência ${oc.protocol}`}
        descricao={`Enviada em ${formatarData(oc.createdAt)}${oc.status === "OPEN" ? ` · aguardando resposta ${textoAguardando(diasAguardando)}` : ""}.`}
        acoes={<SeloOcorrencia situacao={oc.status} />}
      />

      {enviada === "1" && ehAutor && (
        <p role="status" className="mb-4 max-w-3xl rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm text-success">
          Ocorrência enviada à coordenação com o protocolo {oc.protocol}. Você será avisado quando houver resposta.
        </p>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col gap-6">
        <section className="rounded-2xl border border-line bg-surface p-6 shadow-card" aria-labelledby="relato-titulo">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="relato-titulo" className="text-base font-semibold tracking-tight text-navy">
              Relato
            </h2>
            <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
              <Lock size={12} aria-hidden="true" /> Sigiloso
            </span>
          </div>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            {coordenacao &&
              campo(
                "Enviada por",
                oc.anonymous ? (
                  <>
                    <span className="font-medium">Anônima</span>
                    <IdentificarAutor identificar={identificarAutorOcorrencia.bind(null, oc.id)} />
                  </>
                ) : (
                  `${oc.reporter.name} (${ROTULO_PERFIL[oc.reporter.role]})`
                ),
              )}
            {!coordenacao && oc.anonymous && campo("Enviada por", "Você, de forma anônima (a coordenação não vê o seu nome)")}
            {campo(
              "Pessoa envolvida",
              oc.involved
                ? `${oc.involved.name} (${oc.involved.residentProfile ? oc.involved.residentProfile.year : ROTULO_PERFIL[oc.involved.role]})`
                : "Nenhuma pessoa indicada",
            )}
            {campo("Data do ocorrido", formatarDiaCalendario(oc.occurredOn))}
            {campo("Local", oc.location)}
            {oc.otherPeople && campo("Outras pessoas relacionadas", oc.otherPeople)}
          </dl>
          <div className="mt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Relato breve</h3>
            <p className="mt-1.5 whitespace-pre-line rounded-xl border-l-[3px] border-petrol bg-bg px-4 py-3 text-sm leading-relaxed text-ink">{oc.report}</p>
          </div>
          {oc.attachments.length > 0 && (
            <div className="mt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Anexos</h3>
              <ul className="mt-1.5 flex flex-col gap-1.5">
                {oc.attachments.map((a) => (
                  <li key={a.id}>
                    <a
                      href={`/desempenho/ocorrencias/anexo/${a.id}`}
                      className="inline-flex items-center gap-2 text-sm text-petrol-text hover:underline"
                    >
                      <FileText size={16} aria-hidden="true" />
                      {a.fileName}
                      <span className="text-xs text-ink-muted">({formatarTamanho(a.sizeBytes)})</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {ehAutor && oc.status === "OPEN" && (
            <div className="mt-5 border-t border-line pt-4">
              <BotaoAcao
                acao={cancelarOcorrencia.bind(null, oc.id)}
                rotulo="Cancelar ocorrência"
                variante="discreto"
                perigo
                tituloConfirmacao={`Cancelar a ocorrência ${oc.protocol}?`}
                confirmacao="A coordenação não poderá mais respondê-la. Esta ação não pode ser desfeita."
              />
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-surface shadow-card" aria-labelledby="linha-titulo">
          <h2 id="linha-titulo" className="px-6 pb-2 pt-5 text-base font-semibold tracking-tight text-navy">
            Linha do tempo
          </h2>
          <ol className="px-6 pb-5">
            {[
              { rotulo: "Ocorrido", quando: formatarDiaCalendario(oc.occurredOn), feito: true },
              { rotulo: "Enviada à coordenação", quando: formatarData(oc.createdAt), feito: true },
              oc.status === "ANSWERED"
                ? { rotulo: "Respondida pela coordenação", quando: oc.respondedAt ? formatarData(oc.respondedAt) : "", feito: true }
                : oc.status === "CANCELLED"
                  ? { rotulo: "Cancelada por quem enviou", quando: oc.cancelledAt ? formatarData(oc.cancelledAt) : "", feito: true }
                  : { rotulo: "Resposta da coordenação", quando: `aguardando ${textoAguardando(diasAguardando)}`, feito: false },
            ].map((e, i, todos) => (
              <li key={e.rotulo} className="relative grid grid-cols-[0.875rem_minmax(0,1fr)_auto] items-center gap-3 py-2">
                {i < todos.length - 1 && <span aria-hidden="true" className="absolute bottom-[-0.5rem] left-[6px] top-6 w-0.5 bg-line" />}
                <span
                  aria-hidden="true"
                  className={`relative z-[1] h-3.5 w-3.5 rounded-full ${e.feito ? "bg-navy" : "border-2 border-dashed border-warning bg-surface"}`}
                />
                <span className={`text-sm ${e.feito ? "text-ink" : "font-semibold text-warning"}`}>{e.rotulo}</span>
                <span className="text-xs tabular-nums text-ink-muted">{e.quando}</span>
              </li>
            ))}
          </ol>
        </section>
        </div>

        <section className="rounded-2xl border border-line bg-surface p-6 shadow-card" aria-labelledby="resposta-titulo">
          <h2 id="resposta-titulo" className="text-base font-semibold tracking-tight text-navy">
            Resposta da coordenação
          </h2>
          {oc.status === "ANSWERED" && oc.response ? (
            <>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-ink">{oc.response}</p>
              <p className="mt-3 text-xs text-ink-muted">
                Respondida por {oc.respondedBy?.name ?? "coordenação"} em {oc.respondedAt ? formatarData(oc.respondedAt) : ""}.
              </p>
            </>
          ) : oc.status === "CANCELLED" ? (
            <p className="mt-2 text-sm text-ink-muted">
              Cancelada por quem enviou em {oc.cancelledAt ? formatarData(oc.cancelledAt) : ""}.
            </p>
          ) : coordenacao ? (
            <FormularioResposta id={oc.id} />
          ) : (
            <p className="mt-2 text-sm text-ink-muted">Aguardando resposta da coordenação.</p>
          )}
        </section>
      </div>
    </>
  );
}
