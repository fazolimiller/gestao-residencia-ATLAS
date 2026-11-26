import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { hojeBrasil, isoParaBr } from "@/lib/datas";
import { carregarRodada, participantesDoFeedback, respostasDaRodada } from "@/lib/desempenho/rodadas-consultas";
import { rotuloAnoResidencia, rotuloQuadrimestre } from "@/lib/desempenho/regras";
import { ROTULO_PERFIL } from "@/lib/rbac/permissoes";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { SeloSituacaoFormulario } from "@/components/desempenho/selos";
import { RespostaFeedback } from "./resposta";

export const metadata: Metadata = { title: "Dar feedback" };

export default async function DarFeedback({ params }: PageProps<"/desempenho/feedback/[rodada]/[alvo]">) {
  const residente = await exigirPermissao("desempenho.feedback_responder");
  const { rodada: rodadaId, alvo: alvoId } = await params;
  const hoje = hojeBrasil();
  const rodada = await carregarRodada(rodadaId, hoje);
  if (!rodada || rodada.tipo !== "FEEDBACK") notFound();
  const { residentes, staff } = await participantesDoFeedback(rodada, hoje);
  const alvo = staff.find((s) => s.id === alvoId);
  if (!alvo || !residentes.some((r) => r.id === residente.id)) notFound();

  // Só a resposta do próprio residente.
  const [minha] = await respostasDaRodada(rodada.id, { respondente: residente.id, alvo: alvo.id });

  return (
    <>
      <Link
        href={`/desempenho/feedback/${rodada.id}`}
        className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-secondary hover:text-navy"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Lista do staff
      </Link>
      <CabecalhoPagina
        titulo={alvo.nome}
        descricao={`${ROTULO_PERFIL[alvo.papel]} · ${rotuloQuadrimestre(rodada.numero)} de ${rotuloAnoResidencia(rodada.anoResidencia)} · prazo ${isoParaBr(rodada.prazo)}`}
      />
      <div className="max-w-3xl">
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <SeloSituacaoFormulario situacao={rodada.situacao} />
          {minha && (
            <span className="text-ink-secondary">
              {minha.pulou ? "Você optou por não avaliar." : "Você já enviou feedback."}
            </span>
          )}
        </div>
        <RespostaFeedback
          rodadaId={rodada.id}
          alvoId={alvo.id}
          nomeAlvo={alvo.nome}
          conteudo={rodada.conteudo}
          respostas={minha && !minha.pulou ? minha.notas : undefined}
          comentario={minha?.comentario ?? null}
          fechada={rodada.finalizada}
        />
      </div>
    </>
  );
}
