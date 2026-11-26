import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText, Lock } from "lucide-react";
import { exigirUsuario } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { formatarData, formatarDiaCalendario } from "@/lib/datas";
import { formatarTamanho } from "@/lib/cientifico/arquivos";
import { podeVerOcorrencia } from "@/lib/ocorrencias/regras";
import { podeFazer, ROTULO_PERFIL } from "@/lib/rbac/permissoes";
import { cancelarOcorrencia } from "@/server/ocorrencias-acoes";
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
      <CabecalhoPagina titulo={`Ocorrência ${oc.protocol}`} descricao={`Enviada em ${formatarData(oc.createdAt)}.`} />

      {enviada === "1" && ehAutor && (
        <p role="status" className="mb-4 max-w-3xl rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm text-success">
          Ocorrência enviada à coordenação com o protocolo {oc.protocol}. Você será avisado quando houver resposta.
        </p>
      )}

      <div className="flex max-w-3xl flex-col gap-6">
        <section className="rounded-2xl border border-line bg-surface p-6 shadow-card" aria-labelledby="relato-titulo">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="relato-titulo" className="text-base font-semibold tracking-tight text-navy">
              Relato
            </h2>
            <span className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                <Lock size={12} aria-hidden="true" /> Sigiloso
              </span>
              <SeloOcorrencia situacao={oc.status} />
            </span>
          </div>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            {coordenacao && campo("Enviada por", `${oc.reporter.name} (${ROTULO_PERFIL[oc.reporter.role]})`)}
            {campo(
              "Pessoa envolvida",
              `${oc.involved.name} (${oc.involved.residentProfile ? oc.involved.residentProfile.year : ROTULO_PERFIL[oc.involved.role]})`,
            )}
            {campo("Data do ocorrido", formatarDiaCalendario(oc.occurredOn))}
            {campo("Local", oc.location)}
            {oc.otherPeople && campo("Outras pessoas relacionadas", oc.otherPeople)}
          </dl>
          <div className="mt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Relato breve</h3>
            <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink">{oc.report}</p>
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
