import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { hojeBrasil, isoParaBr } from "@/lib/datas";
import { carregarRodada, participantesDoFeedback } from "@/lib/desempenho/rodadas-consultas";
import { ROTULO_PERFIL } from "@/lib/rbac/permissoes";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { SeloResposta, SeloSituacaoFormulario, type SituacaoResposta } from "@/components/desempenho/selos";
import { ProgressoResponder, pendentesPrimeiro } from "@/components/desempenho/progresso-responder";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { naoAvaliarStaff } from "@/server/rodadas-acoes";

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
  const aberta = !rodada.finalizada;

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
        titulo={`Feedback · ${rodada.rotulo}`}
        descricao={`Prazo ${isoParaBr(rodada.prazo)}. ${
          pendentes === 0 ? "Você concluiu todos; ainda pode revisar enquanto a rodada estiver aberta." : `Faltam ${pendentes} de ${lista.length}.`
        } Este questionário é anônimo.`}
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
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 text-sm">
            <span className="min-w-0">
              <span className="font-medium text-navy">{s.nome}</span>{" "}
              <span className="text-xs text-ink-muted">({ROTULO_PERFIL[s.papel]})</span>
            </span>
            <span className="flex flex-wrap items-center gap-2">
              <SeloResposta situacao={s.situacao} />
              {aberta && s.situacao !== "nao_avaliado" && (
                <BotaoAcao
                  acao={naoAvaliarStaff.bind(null, rodada.id, s.id)}
                  rotulo="Não avaliar"
                  rotuloAcessivel={`Não avaliar ${s.nome}`}
                  variante="discreto"
                  tituloConfirmacao={`Não avaliar ${s.nome}?`}
                  confirmacao={`${
                    s.situacao === "respondida" ? "O que você já respondeu sobre esta pessoa será descartado. " : ""
                  }Se mudar de ideia, você pode avaliar até o término do prazo (${isoParaBr(rodada.prazo)}).`}
                />
              )}
              <Link
                href={`/desempenho/feedback/${rodada.id}/${s.id}`}
                aria-label={`${s.situacao === "respondida" ? "Revisar" : aberta ? "Avaliar" : "Ver"} ${s.nome}`}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium ${
                  s.situacao === "pendente" && aberta
                    ? "border border-navy bg-navy text-white hover:bg-navy/90"
                    : "border border-navy text-navy hover:bg-bg"
                }`}
              >
                {s.situacao === "respondida" ? "Revisar" : aberta ? "Avaliar" : "Ver"}
                <ChevronRight size={14} aria-hidden="true" />
              </Link>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
