import "server-only";
import { cache } from "react";
import { podeFazer, type Perfil } from "@/lib/rbac/permissoes";
import { rotuloAnoResidencia, rotuloQuadrimestre } from "./regras";
import { pendenciaDaRodada } from "./rodadas";
import { participantesDaAvaliacao, participantesDoFeedback, rodadasDoTipo } from "./rodadas-consultas";

export type PendenciaDesempenho = {
  chave: string;
  mensagem: string;
  link: string;
  /** Rodada aberta com respostas pendentes (vira o aviso automático do quadro de avisos). */
  rodada?: { id: string; tipo: "EVALUATION" | "FEEDBACK"; rotulo: string; prazo: string; faltam: number };
};

/**
 * Pendências do Desempenho de uma pessoa, calculadas ao abrir o sistema (sem agendador):
 * - `abertas`: rodadas abertas, com prazo em dia, em que ainda falta responder (aparecem no Início);
 * - `vencidas`: as mesmas, com o prazo vencido (aparecem no Início e no sino).
 * A coordenação também vê, em `abertas`, a Avaliação finalizada com notas ainda não publicadas.
 */
export const pendenciasDesempenho = cache(async function pendenciasDesempenho(
  usuarioId: string,
  perfil: Perfil,
  hoje: string,
): Promise<{ abertas: PendenciaDesempenho[]; vencidas: PendenciaDesempenho[] }> {
  // `cache`: o layout (sino) e o Início pedem a mesma coisa na mesma requisição.
  const usuario = { id: usuarioId, perfil };
  const avalia = podeFazer(usuario.perfil, "desempenho.avaliar");
  const responde = podeFazer(usuario.perfil, "desempenho.feedback_responder");
  const coordenacao = podeFazer(usuario.perfil, "desempenho.gerenciar");
  const abertas: PendenciaDesempenho[] = [];
  const vencidas: PendenciaDesempenho[] = [];

  if (!avalia && !responde) return { abertas, vencidas };

  const [avaliacoes, feedbacks] = await Promise.all([
    avalia ? rodadasDoTipo("EVALUATION", hoje) : Promise.resolve([]),
    responde ? rodadasDoTipo("FEEDBACK", hoje) : Promise.resolve([]),
  ]);

  for (const rodada of [...avaliacoes, ...feedbacks]) {
    const rotulo = `${rotuloQuadrimestre(rodada.numero)} de ${rotuloAnoResidencia(rodada.anoResidencia)}`;
    const ehAvaliacao = rodada.tipo === "EVALUATION";

    if (rodada.finalizada) {
      // Arquivada: a coordenação decidiu tirá-la das listas; não gera lembrete.
      if (ehAvaliacao && coordenacao && !rodada.notasPublicadasEm && !rodada.arquivadaEm) {
        abertas.push({
          chave: `desempenho-publicar-${rodada.id}`,
          mensagem: `Avaliação do ${rotulo} finalizada: confira e publique as notas Ético-profissional.`,
          link: `/desempenho/avaliacao/${rodada.id}/resultado`,
        });
      }
      continue;
    }

    const { progresso } = ehAvaliacao
      ? await participantesDaAvaliacao(rodada, hoje)
      : await participantesDoFeedback(rodada, hoje);
    const pendencia = pendenciaDaRodada(
      {
        tipo: rodada.tipo,
        rotuloQuadrimestre: rotulo,
        prazo: rodada.prazo,
        faltam: progresso.faltamPorRespondente.get(usuario.id) ?? 0,
      },
      hoje,
    );
    if (!pendencia) continue;
    const item: PendenciaDesempenho = {
      chave: `desempenho-${rodada.id}`,
      mensagem: pendencia.mensagem,
      link: ehAvaliacao ? `/desempenho/avaliacao/${rodada.id}` : `/desempenho/feedback/${rodada.id}`,
      rodada: {
        id: rodada.id,
        tipo: rodada.tipo,
        rotulo,
        prazo: rodada.prazo,
        faltam: progresso.faltamPorRespondente.get(usuario.id) ?? 0,
      },
    };
    (pendencia.vencida ? vencidas : abertas).push(item);
  }
  return { abertas, vencidas };
});
