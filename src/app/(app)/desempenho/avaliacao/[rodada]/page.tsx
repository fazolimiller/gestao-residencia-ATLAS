import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight, CircleCheck } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { hojeBrasil, isoParaBr } from "@/lib/datas";
import { ANOS_RESIDENTE } from "@/lib/desempenho/notas";
import { carregarRodada, mediasAnteriores, participantesDaAvaliacao } from "@/lib/desempenho/rodadas-consultas";
import { formatarNota } from "@/lib/desempenho/regras";
import { manterMediaAnterior, naoAvaliarResidente } from "@/server/rodadas-acoes";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { SeloResposta, SeloSituacaoFormulario, type SituacaoResposta } from "@/components/desempenho/selos";
import { EtiquetaAno } from "@/components/escala/etiqueta-ano";
import { ProgressoResponder, pendentesPrimeiro } from "@/components/desempenho/progresso-responder";

export const metadata: Metadata = { title: "Avaliar residentes" };

/** Lista de residentes que o avaliador precisa avaliar nesta rodada, com a situação de cada um. */
export default async function AvaliarRodada({ params, searchParams }: PageProps<"/desempenho/avaliacao/[rodada]">) {
  const avaliador = await exigirPermissao("desempenho.avaliar");
  const hoje = hojeBrasil();
  const rodada = await carregarRodada((await params).rodada, hoje);
  if (!rodada || rodada.tipo !== "EVALUATION") notFound();

  const { salvo } = await searchParams;
  const [{ residentes }, respostas] = await Promise.all([
    participantesDaAvaliacao(rodada, hoje),
    db.formResponse.findMany({
      where: { roundId: rodada.id, respondentId: avaliador.id },
      select: { targetId: true, skipped: true, keptScore: true, keptById: true },
    }),
  ]);
  const porAlvo = new Map(respostas.map((r) => [r.targetId, r]));
  const avaliaveis = residentes.filter((r) => r.id !== avaliador.id);
  // Média da avaliação anterior mais recente deste avaliador a cada residente (para o "Manter").
  const anteriores = await mediasAnteriores(rodada, avaliador.id, avaliaveis.map((r) => r.id));
  const lista = avaliaveis.map((r) => {
    const resposta = porAlvo.get(r.id);
    const situacao: SituacaoResposta = !resposta
      ? "pendente"
      : resposta.skipped
        ? "nao_avaliado"
        : resposta.keptScore !== null
          ? "mantida"
          : "respondida";
    return {
      ...r,
      situacao,
      mantida: resposta?.keptScore != null ? Number(resposta.keptScore) : null,
      pelaCoordenacao: resposta?.keptById != null,
      anterior: anteriores.get(r.id) ?? null,
    };
  });
  const aberta = !rodada.finalizada;
  const salvoAgora = typeof salvo === "string" ? lista.find((l) => l.id === salvo) : undefined;
  const pendentes = lista.filter((l) => l.situacao === "pendente").length;
  // Próximo pendente: na ordem da tela (por ano, R1 a R3).
  const proximo = ANOS_RESIDENTE.flatMap((ano) => lista.filter((l) => l.anoResidente === ano)).find((l) => l.situacao === "pendente");

  return (
    <>
      <Link
        href="/desempenho/avaliacao"
        className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-secondary hover:text-navy"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Avaliação
      </Link>
      <CabecalhoPagina
        titulo={`Avaliação · ${rodada.rotulo}`}
        descricao={`Prazo ${isoParaBr(rodada.prazo)}. ${
          pendentes === 0 ? "Você concluiu todas; ainda pode revisar enquanto a rodada estiver aberta." : `Faltam ${pendentes} de ${lista.length}.`
        }`}
      />
      <div className="mb-4">
        <SeloSituacaoFormulario situacao={rodada.situacao} />
      </div>
      {salvoAgora && (
        <p
          role="status"
          className="mb-4 flex max-w-3xl items-center gap-2 rounded-xl border border-success/30 bg-success/10 px-3.5 py-2.5 text-sm text-success"
        >
          <CircleCheck size={16} className="shrink-0" aria-hidden="true" />
          Avaliação de {salvoAgora.nome} salva.
          {pendentes === 0 ? " Você avaliou todos os residentes." : ""}
        </p>
      )}
      <ProgressoResponder
        feitas={lista.length - pendentes}
        total={lista.length}
        alvo="residentes avaliados"
        prazo={rodada.prazo}
        hoje={hoje}
        proximo={proximo ? { nome: proximo.nome, href: `/desempenho/avaliacao/${rodada.id}/${proximo.id}` } : null}
      />
      <div className="flex max-w-3xl flex-col gap-5">
        {ANOS_RESIDENTE.map((ano) => {
          const doAno = pendentesPrimeiro(lista.filter((l) => l.anoResidente === ano));
          if (doAno.length === 0) return null;
          return (
            <section key={ano} aria-labelledby={`grupo-${ano}`}>
              <h2 id={`grupo-${ano}`} className="pb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                {ano} · {doAno.length} residente{doAno.length === 1 ? "" : "s"}
              </h2>
              <ul className="divide-y divide-line rounded-2xl border border-line bg-surface shadow-card">
                {doAno.map((r) => {
                  const href = `/desempenho/avaliacao/${rodada.id}/${r.id}`;
                  const pendente = r.situacao === "pendente";
                  return (
                    <li key={r.id} className="px-4 py-3">
                      <div className="flex items-center justify-between gap-3">
                        <Link
                          href={href}
                          className="flex min-w-0 items-center gap-2 rounded text-sm font-medium text-navy hover:underline"
                        >
                          <EtiquetaAno ano={r.anoResidente} />
                          <span className="truncate">{r.nome}</span>
                        </Link>
                        <SeloResposta situacao={r.situacao} />
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                        <p className="text-xs text-ink-secondary">
                          {r.mantida !== null ? (
                            <>
                              {r.pelaCoordenacao ? "Média copiada pela coordenação" : "Média mantida"}{" "}
                              <span className="font-semibold tabular-nums text-navy">{formatarNota(r.mantida)}</span>
                            </>
                          ) : r.anterior ? (
                            <>
                              Sua avaliação anterior:{" "}
                              <span className="font-semibold tabular-nums text-navy">{formatarNota(r.anterior.media)}</span>
                              <span className="text-ink-muted"> · {r.anterior.rotulo}</span>
                            </>
                          ) : (
                            <span className="text-ink-muted">Sem avaliação anterior sua</span>
                          )}
                        </p>
                        <div className="flex flex-wrap items-start gap-2">
                          {aberta && pendente && r.anterior && (
                            <BotaoAcao
                              acao={manterMediaAnterior.bind(null, rodada.id, r.id)}
                              rotulo={`Manter ${formatarNota(r.anterior.media)}`}
                              rotuloAcessivel={`Manter a média ${formatarNota(r.anterior.media)} de ${r.nome}`}
                            />
                          )}
                          {aberta && pendente && (
                            <BotaoAcao
                              acao={naoAvaliarResidente.bind(null, rodada.id, r.id)}
                              rotulo="Não avaliar"
                              rotuloAcessivel={`Não avaliar ${r.nome}`}
                              variante="discreto"
                              tituloConfirmacao={`Não avaliar ${r.nome}?`}
                              confirmacao="Você não dará notas a este residente neste quadrimestre. Enquanto a rodada estiver aberta, você pode voltar e avaliar."
                            />
                          )}
                          <Link
                            href={href}
                            aria-label={`${pendente ? "Avaliar" : aberta ? "Revisar" : "Ver"} ${r.nome}`}
                            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium ${
                              pendente ? "bg-navy text-white hover:bg-navy/90" : "border border-line text-ink-secondary hover:bg-bg"
                            }`}
                          >
                            {pendente ? "Avaliar" : aberta ? "Revisar" : "Ver"}
                            <ChevronRight size={14} aria-hidden="true" />
                          </Link>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
