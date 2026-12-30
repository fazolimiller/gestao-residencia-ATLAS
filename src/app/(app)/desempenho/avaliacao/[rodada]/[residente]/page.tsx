import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CircleCheck } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { hojeBrasil, isoParaBr } from "@/lib/datas";
import {
  carregarRodada,
  participantesDaAvaliacao,
  respostasDaRodada,
} from "@/lib/desempenho/rodadas-consultas";
import { formatarNota } from "@/lib/desempenho/regras";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { SeloSituacaoFormulario } from "@/components/desempenho/selos";
import { RespostaAvaliacao } from "./resposta";

export const metadata: Metadata = { title: "Avaliar residente" };

export default async function AvaliarResidente({
  params,
  searchParams,
}: PageProps<"/desempenho/avaliacao/[rodada]/[residente]">) {
  const avaliador = await exigirPermissao("desempenho.avaliar");
  const { rodada: rodadaId, residente: residenteId } = await params;
  const { salvo } = await searchParams;
  const hoje = hojeBrasil();
  const rodada = await carregarRodada(rodadaId, hoje);
  if (!rodada || rodada.tipo !== "EVALUATION") notFound();
  const { residentes } = await participantesDaAvaliacao(rodada, hoje);
  const residente = residentes.find((r) => r.id === residenteId);
  if (!residente || residente.id === avaliador.id) notFound();

  // Só a resposta do próprio avaliador (ninguém vê a avaliação dos outros aqui).
  const [[minha], feitas] = await Promise.all([
    respostasDaRodada(rodada, { respondente: avaliador.id, alvo: residente.id }),
    db.formResponse.findMany({ where: { roundId: rodada.id, respondentId: avaliador.id }, select: { targetId: true } }),
  ]);
  // Há outro residente pendente depois deste? Se não, o botão principal volta à lista.
  const respondidos = new Set(feitas.map((f) => f.targetId));
  const haProximo = residentes.some((r) => r.id !== residente.id && r.id !== avaliador.id && !respondidos.has(r.id));
  // Veio de "Salvar e ir para o próximo": confirma quem acabou de ser salvo.
  const anterior = typeof salvo === "string" ? residentes.find((r) => r.id === salvo) : undefined;

  return (
    <>
      <Link
        href={`/desempenho/avaliacao/${rodada.id}`}
        className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-secondary hover:text-navy"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Lista de residentes
      </Link>
      <CabecalhoPagina
        titulo={residente.nome}
        descricao={`${residente.anoResidente} · ${rodada.rotulo} · prazo ${isoParaBr(rodada.prazo)}`}
      />
      <div className="max-w-3xl">
        {anterior && (
          <p
            role="status"
            className="mb-4 flex items-center gap-2 rounded-xl border border-success/30 bg-success/10 px-3.5 py-2.5 text-sm text-success"
          >
            <CircleCheck size={16} className="shrink-0" aria-hidden="true" />
            Avaliação de {anterior.nome} salva. Agora: {residente.nome}.
          </p>
        )}
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <SeloSituacaoFormulario situacao={rodada.situacao} />
          {minha && (
            <span className="text-ink-secondary">
              {minha.pulou
                ? "Você optou por não avaliar este residente."
                : minha.mantida
                  ? `${minha.mantida.pelaCoordenacao ? "A coordenação copiou a sua média" : "Você manteve a média"} ${formatarNota(minha.mantida.media)}${minha.mantida.rotulo ? ` (${minha.mantida.rotulo})` : ""}. Se responder o formulário, ele substitui essa média.`
                  : "Você já avaliou este residente."}
            </span>
          )}
        </div>
        {avaliador.perfil !== "COORDINATOR" && !rodada.finalizada && (
          <p className="mb-4 text-xs text-ink-secondary">
            Sua avaliação passa pela aprovação da coordenação antes de entrar na nota Ético-profissional. Ao alterá-la,
            ela volta a aguardar aprovação.
          </p>
        )}
        <RespostaAvaliacao
          rodadaId={rodada.id}
          residenteId={residente.id}
          conteudo={rodada.conteudo}
          key={residente.id}
          respostas={minha && !minha.pulou && !minha.mantida ? minha.itens : undefined}
          comentario={minha?.comentario ?? null}
          fechada={rodada.finalizada}
          haProximo={haProximo}
        />
      </div>
    </>
  );
}
