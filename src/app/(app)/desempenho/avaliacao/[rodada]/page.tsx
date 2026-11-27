import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { hojeBrasil, isoParaBr } from "@/lib/datas";
import { ANOS_RESIDENTE } from "@/lib/desempenho/notas";
import { carregarRodada, participantesDaAvaliacao } from "@/lib/desempenho/rodadas-consultas";
import { rotuloAnoResidencia, rotuloQuadrimestre } from "@/lib/desempenho/regras";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { SeloResposta, SeloSituacaoFormulario, type SituacaoResposta } from "@/components/desempenho/selos";
import { EtiquetaAno } from "@/components/escala/etiqueta-ano";
import { ProgressoResponder, pendentesPrimeiro } from "@/components/desempenho/progresso-responder";

export const metadata: Metadata = { title: "Avaliar residentes" };

/** Lista de residentes que o avaliador precisa avaliar nesta rodada, com a situação de cada um. */
export default async function AvaliarRodada({ params }: PageProps<"/desempenho/avaliacao/[rodada]">) {
  const avaliador = await exigirPermissao("desempenho.avaliar");
  const hoje = hojeBrasil();
  const rodada = await carregarRodada((await params).rodada, hoje);
  if (!rodada || rodada.tipo !== "EVALUATION") notFound();

  const [{ residentes }, respostas] = await Promise.all([
    participantesDaAvaliacao(rodada, hoje),
    db.formResponse.findMany({
      where: { roundId: rodada.id, respondentId: avaliador.id },
      select: { targetId: true, skipped: true },
    }),
  ]);
  const porAlvo = new Map(respostas.map((r) => [r.targetId, r.skipped]));
  const lista = residentes
    .filter((r) => r.id !== avaliador.id)
    .map((r) => {
      const situacao: SituacaoResposta = !porAlvo.has(r.id) ? "pendente" : porAlvo.get(r.id) ? "nao_avaliado" : "respondida";
      return { ...r, situacao };
    });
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
        titulo={`Avaliação · ${rotuloQuadrimestre(rodada.numero)} de ${rotuloAnoResidencia(rodada.anoResidencia)}`}
        descricao={`Prazo ${isoParaBr(rodada.prazo)}. ${
          pendentes === 0 ? "Você concluiu todas; ainda pode revisar enquanto a rodada estiver aberta." : `Faltam ${pendentes} de ${lista.length}.`
        }`}
      />
      <div className="mb-4">
        <SeloSituacaoFormulario situacao={rodada.situacao} />
      </div>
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
                {doAno.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/desempenho/avaliacao/${rodada.id}/${r.id}`}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-bg"
                    >
                      <span className="flex items-center gap-2 font-medium text-navy">
                        <EtiquetaAno ano={r.anoResidente} />
                        {r.nome}
                      </span>
                      <span className="flex items-center gap-2">
                        <SeloResposta situacao={r.situacao} />
                        <ChevronRight size={16} className="text-ink-muted" aria-hidden="true" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
