import "server-only";
import { db } from "@/lib/db";
import type { UsuarioSessao } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";
import { pendenciasDesempenho } from "@/lib/desempenho/pendencias";
import { rotuloAnoResidencia, rotuloQuadrimestre } from "@/lib/desempenho/regras";
import { participantesDaAvaliacao, participantesDoFeedback, rodadasDoTipo } from "@/lib/desempenho/rodadas-consultas";
import {
  faixaDoPrazo,
  faixaDoPrazoGestao,
  PUBLICO_AVISO_AUTOMATICO,
  resumoAndamento,
  TEXTOS_PADRAO_AVISO_AUTOMATICO,
  TIPOS_AVISO_AUTOMATICO,
  type ItemAvisoAutomatico,
  type TextosAvisoAutomatico,
  type TipoAvisoAutomatico,
} from "@/lib/avisos-automaticos";

/** Textos atuais de cada aviso automático (os padrão, enquanto a coordenação não editar). */
export async function textosDosAvisosAutomaticos(): Promise<Record<TipoAvisoAutomatico, TextosAvisoAutomatico>> {
  const salvos = await db.automaticAnnouncement.findMany({ select: { kind: true, title: true, body: true, buttonLabel: true } });
  const textos = { ...TEXTOS_PADRAO_AVISO_AUTOMATICO };
  for (const s of salvos) textos[s.kind] = { titulo: s.title, texto: s.body, botao: s.buttonLabel };
  return textos;
}

/** Andamento das rodadas abertas de um tipo, para a coordenação (quem ainda não terminou). */
async function andamentoParaGestao(tipo: TipoAvisoAutomatico, hoje: string) {
  const abertas = (await rodadasDoTipo(tipo, hoje)).filter((r) => !r.finalizada);
  return Promise.all(
    abertas.map(async (rodada) => {
      const rotulo = `${rotuloQuadrimestre(rodada.numero)} de ${rotuloAnoResidencia(rodada.anoResidencia)}`;
      const pessoas =
        tipo === "EVALUATION"
          ? await participantesDaAvaliacao(rodada, hoje).then(({ avaliadores, progresso }) =>
              avaliadores.map((a) => ({ nome: a.nome, faltam: progresso.faltamPorRespondente.get(a.id) ?? 0 })),
            )
          : await participantesDoFeedback(rodada, hoje).then(({ residentes, progresso }) =>
              residentes.map((r) => ({ nome: r.nome, faltam: progresso.faltamPorRespondente.get(r.id) ?? 0 })),
            );
      const faltam = pessoas.filter((p) => p.faltam > 0).map((p) => p.nome);
      return {
        rodadaId: rodada.id,
        rotulo,
        link: tipo === "EVALUATION" ? `/desempenho/avaliacao/${rodada.id}/resultado` : `/desempenho/feedback/${rodada.id}/resultado`,
        faixa: faixaDoPrazoGestao(rodada.prazo, hoje),
        andamento: resumoAndamento(tipo, pessoas.length - faltam.length, pessoas.length),
        faltam,
      };
    }),
  );
}

/**
 * Avisos automáticos do quadro de avisos: cada pessoa vê o do formulário que ainda tem para
 * responder; a coordenação vê sempre os dois (para acompanhar e editar), mesmo sem rodada aberta.
 */
export async function carregarAvisosAutomaticos(usuario: UsuarioSessao, hoje: string): Promise<ItemAvisoAutomatico[]> {
  if (usuario.perfil === "GRADUATE") return [];
  const coordenacao = podeFazer(usuario.perfil, "aviso.publicar");
  const [textos, pendencias] = await Promise.all([
    textosDosAvisosAutomaticos(),
    pendenciasDesempenho(usuario.id, usuario.perfil, hoje),
  ]);
  const minhas = [...pendencias.vencidas, ...pendencias.abertas].flatMap((p) => (p.rodada ? [{ ...p.rodada, link: p.link }] : []));

  const itens: ItemAvisoAutomatico[] = [];
  for (const tipo of TIPOS_AVISO_AUTOMATICO) {
    const pessoais = minhas
      .filter((r) => r.tipo === tipo && r.faltam > 0)
      .map((r) => ({ rodadaId: r.id, rotulo: r.rotulo, link: r.link, faixa: faixaDoPrazo({ tipo, prazo: r.prazo, faltam: r.faltam }, hoje) }));
    if (pessoais.length === 0 && !coordenacao) continue;
    itens.push({
      tipo,
      ...textos[tipo],
      pessoais,
      gestao: coordenacao ? { publico: PUBLICO_AVISO_AUTOMATICO[tipo], rodadas: await andamentoParaGestao(tipo, hoje) } : undefined,
    });
  }
  return itens;
}
