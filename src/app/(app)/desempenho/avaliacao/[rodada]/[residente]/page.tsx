import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { hojeBrasil, isoParaBr } from "@/lib/datas";
import {
  carregarRodada,
  participantesDaAvaliacao,
  respostasDaRodada,
} from "@/lib/desempenho/rodadas-consultas";
import { rotuloAnoResidencia, rotuloQuadrimestre } from "@/lib/desempenho/regras";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { SeloSituacaoFormulario } from "@/components/desempenho/selos";
import { RespostaAvaliacao } from "./resposta";

export const metadata: Metadata = { title: "Avaliar residente" };

export default async function AvaliarResidente({ params }: PageProps<"/desempenho/avaliacao/[rodada]/[residente]">) {
  const avaliador = await exigirPermissao("desempenho.avaliar");
  const { rodada: rodadaId, residente: residenteId } = await params;
  const hoje = hojeBrasil();
  const rodada = await carregarRodada(rodadaId, hoje);
  if (!rodada || rodada.tipo !== "EVALUATION") notFound();
  const { residentes } = await participantesDaAvaliacao(rodada, hoje);
  const residente = residentes.find((r) => r.id === residenteId);
  if (!residente || residente.id === avaliador.id) notFound();

  // Só a resposta do próprio avaliador (ninguém vê a avaliação dos outros aqui).
  const [minha] = await respostasDaRodada(rodada.id, { respondente: avaliador.id, alvo: residente.id });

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
        descricao={`${residente.anoResidente} · ${rotuloQuadrimestre(rodada.numero)} de ${rotuloAnoResidencia(rodada.anoResidencia)} · prazo ${isoParaBr(rodada.prazo)}`}
      />
      <div className="max-w-3xl">
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <SeloSituacaoFormulario situacao={rodada.situacao} />
          {minha && (
            <span className="text-ink-secondary">
              {minha.pulou ? "Você optou por não avaliar este residente." : "Você já avaliou este residente."}
            </span>
          )}
        </div>
        <RespostaAvaliacao
          rodadaId={rodada.id}
          residenteId={residente.id}
          nomeResidente={residente.nome}
          conteudo={rodada.conteudo}
          respostas={minha && !minha.pulou ? minha.notas : undefined}
          comentario={minha?.comentario ?? null}
          fechada={rodada.finalizada}
        />
      </div>
    </>
  );
}
