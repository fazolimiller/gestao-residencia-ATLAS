import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { hojeBrasil, isoParaBr } from "@/lib/datas";
import { carregarRodada, participantesDoFeedback } from "@/lib/desempenho/rodadas-consultas";
import { rotuloAnoResidencia, rotuloQuadrimestre } from "@/lib/desempenho/regras";
import { ROTULO_PERFIL } from "@/lib/rbac/permissoes";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { SeloResposta, SeloSituacaoFormulario, type SituacaoResposta } from "@/components/desempenho/selos";
import { ProgressoResponder, pendentesPrimeiro } from "@/components/desempenho/progresso-responder";

export const metadata: Metadata = { title: "Dar feedback" };

/** Lista do staff que o residente pode avaliar nesta rodada, com a situação de cada um. */
export default async function FeedbackRodada({ params }: PageProps<"/desempenho/feedback/[rodada]">) {
  const residente = await exigirPermissao("desempenho.feedback_responder");
  const hoje = hojeBrasil();
  const rodada = await carregarRodada((await params).rodada, hoje);
  if (!rodada || rodada.tipo !== "FEEDBACK") notFound();

  const [{ residentes, staff }, respostas] = await Promise.all([
    participantesDoFeedback(rodada, hoje),
    db.formResponse.findMany({
      where: { roundId: rodada.id, respondentId: residente.id },
      select: { targetId: true, skipped: true },
    }),
  ]);
  if (!residentes.some((r) => r.id === residente.id)) notFound();
  const porAlvo = new Map(respostas.map((r) => [r.targetId, r.skipped]));
  const lista = staff.map((s) => {
    const situacao: SituacaoResposta = !porAlvo.has(s.id) ? "pendente" : porAlvo.get(s.id) ? "nao_avaliado" : "respondida";
    return { ...s, situacao };
  });
  const pendentes = lista.filter((l) => l.situacao === "pendente").length;
  const proximo = lista.find((l) => l.situacao === "pendente");

  return (
    <>
      <Link
        href="/desempenho/feedback"
        className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-secondary hover:text-navy"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Feedback
      </Link>
      <CabecalhoPagina
        titulo={`Feedback · ${rotuloQuadrimestre(rodada.numero)} de ${rotuloAnoResidencia(rodada.anoResidencia)}`}
        descricao={`Prazo ${isoParaBr(rodada.prazo)}. ${
          pendentes === 0 ? "Você concluiu todos; ainda pode revisar enquanto a rodada estiver aberta." : `Faltam ${pendentes} de ${lista.length}.`
        } Suas respostas são anônimas para o preceptor.`}
      />
      <div className="mb-4">
        <SeloSituacaoFormulario situacao={rodada.situacao} />
      </div>
      <ProgressoResponder
        feitas={lista.length - pendentes}
        total={lista.length}
        alvo="pessoas do staff"
        prazo={rodada.prazo}
        hoje={hoje}
        proximo={proximo ? { nome: proximo.nome, href: `/desempenho/feedback/${rodada.id}/${proximo.id}` } : null}
      />
      <ul className="max-w-3xl divide-y divide-line rounded-2xl border border-line bg-surface shadow-card">
        {pendentesPrimeiro(lista).map((s) => (
          <li key={s.id}>
            <Link
              href={`/desempenho/feedback/${rodada.id}/${s.id}`}
              className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-bg"
            >
              <span>
                <span className="font-medium text-navy">{s.nome}</span>{" "}
                <span className="text-xs text-ink-muted">({ROTULO_PERFIL[s.papel]})</span>
              </span>
              <span className="flex items-center gap-2">
                <SeloResposta situacao={s.situacao} />
                <ChevronRight size={16} className="text-ink-muted" aria-hidden="true" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
