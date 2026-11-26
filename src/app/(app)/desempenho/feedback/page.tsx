import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { exigirUsuario } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { hojeBrasil, isoParaBr } from "@/lib/datas";
import { obterParametros } from "@/lib/desempenho/consultas";
import { chaveQuadrimestre } from "@/lib/desempenho/notas";
import {
  carregarRodada,
  participantesDoFeedback,
  resultadosAnonimos,
  rodadasDoTipo,
} from "@/lib/desempenho/rodadas-consultas";
import {
  anosOferecidos,
  NUMEROS_QUADRIMESTRE,
  quadrimestreDaData,
  rotuloAnoResidencia,
  rotuloQuadrimestre,
} from "@/lib/desempenho/regras";
import { podeFazer, ROTULO_PERFIL } from "@/lib/rbac/permissoes";
import { CabecalhoPagina, Cartao } from "@/components/ui/cabecalho-pagina";
import { SeloResposta, SeloSituacaoFormulario, type SituacaoResposta } from "@/components/desempenho/selos";
import { FormularioAbrirRodada } from "@/components/desempenho/abrir-rodada";
import { ResultadoFeedback } from "@/components/desempenho/resultado-feedback";

import { escolherAno, filtrarRodadas } from "@/lib/desempenho/rodadas";
import { SeletorAnoResultados } from "@/components/desempenho/seletor-ano";

export const metadata: Metadata = { title: "Feedback" };

export default async function Feedback({ searchParams }: PageProps<"/desempenho/feedback">) {
  const usuario = await exigirUsuario();
  const responde = podeFazer(usuario.perfil, "desempenho.feedback_responder");
  const recebe = podeFazer(usuario.perfil, "desempenho.feedback_proprio");
  const coordenacao = podeFazer(usuario.perfil, "desempenho.gerenciar");
  if (!responde && !recebe) redirect("/?acesso=negado");

  const hoje = hojeBrasil();
  const [rodadas, parametros] = await Promise.all([rodadasDoTipo("FEEDBACK", hoje), obterParametros()]);

  // Ano escolhido (ex.: 2025/2026) e ativos/arquivados. Rodadas ainda abertas aparecem sempre entre
  // os ativos, seja qual for o ano, para não passarem despercebidas.
  const filtros = await searchParams;
  const anoAtual = quadrimestreDaData(hoje).anoInicio;
  // Como em Quadrimestres: o ano atual e os cinco seguintes (para abrir rodadas futuras).
  const anos = anosOferecidos(hoje);
  const ano = escolherAno(filtros.ano, anos, anoAtual);
  const arquivados = filtros.arquivados === "1";
  const doAno = filtrarRodadas(rodadas, { ano, arquivados });
  const visiveis = arquivados ? doAno : [...rodadas.filter((r) => !r.finalizada && r.anoResidencia !== ano), ...doAno];
  const quantidadeArquivadas = filtrarRodadas(rodadas, { ano, arquivados: true }).length;

  // Residente: rodadas abertas de que participa, com a situação de cada pessoa do staff.
  const minhas = responde
    ? (
        await Promise.all(
          rodadas
            .filter((r) => !r.finalizada)
            .map(async (rodada) => {
              const [{ residentes, staff }, respostas] = await Promise.all([
                participantesDoFeedback(rodada, hoje),
                db.formResponse.findMany({
                  where: { roundId: rodada.id, respondentId: usuario.id },
                  select: { targetId: true, skipped: true },
                }),
              ]);
              if (!residentes.some((r) => r.id === usuario.id)) return null;
              const porAlvo = new Map(respostas.map((r) => [r.targetId, r.skipped]));
              const lista = staff.map((s) => {
                const situacao: SituacaoResposta = !porAlvo.has(s.id)
                  ? "pendente"
                  : porAlvo.get(s.id)
                    ? "nao_avaliado"
                    : "respondida";
                return { ...s, situacao };
              });
              return { rodada, lista, pendentes: lista.filter((l) => l.situacao === "pendente").length };
            }),
        )
      ).filter((x) => x !== null)
    : [];

  // Staff: o próprio resultado nas rodadas finalizadas (nunca mostra quem respondeu).
  const meusResultados = recebe
    ? (
        await Promise.all(
          doAno
            .filter((r) => r.finalizada)
            .map(async (resumo) => {
              const rodada = await carregarRodada(resumo.id, hoje);
              if (!rodada) return null;
              const [resultado] = await resultadosAnonimos(rodada, { alvo: usuario.id });
              return resultado ? { rodada, resultado } : null;
            }),
        )
      ).filter((x) => x !== null)
    : [];

  // Coordenação: abrir e acompanhar.
  const progresso = coordenacao
    ? await Promise.all(visiveis.map(async (r) => ({ rodada: r, ...(await participantesDoFeedback(r, hoje)) })))
    : [];
  const jaAbertos = new Set(rodadas.map((r) => chaveQuadrimestre(r.anoResidencia, r.numero)));
  // Quadrimestres do ano escolhido que ainda não têm esta rodada.
  const disponiveis = NUMEROS_QUADRIMESTRE.map((numero) => ({ anoResidencia: ano, numero })).filter(
    (q) => !jaAbertos.has(chaveQuadrimestre(q.anoResidencia, q.numero)),
  );

  return (
    <>
      <CabecalhoPagina
        titulo="Feedback"
        descricao={
          responde
            ? "Avalie cada preceptor e coordenador no quadrimestre. Suas respostas são anônimas para o preceptor."
            : "Resultado do feedback dos residentes sobre você, por quadrimestre, sem identificar quem respondeu. O resultado aparece quando o feedback é finalizado."
        }
      />

      {recebe && (
        <SeletorAnoResultados
          base="/desempenho/feedback"
          anos={anos}
          ano={ano}
          arquivados={arquivados}
          quantidadeArquivadas={quantidadeArquivadas}
        />
      )}

      <div className={`grid gap-6 ${coordenacao ? "xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : ""}`}>
        <div className="flex flex-col gap-6">
          {responde && minhas.length === 0 && (
            <Cartao titulo="Seu feedback">
              <p className="text-ink-muted">Nenhum feedback aberto no momento.</p>
            </Cartao>
          )}
          {minhas.map(({ rodada, lista, pendentes }) => (
            <section
              key={rodada.id}
              aria-labelledby={`rodada-${rodada.id}`}
              className="rounded-2xl border border-line bg-surface p-6 shadow-card"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 id={`rodada-${rodada.id}`} className="text-base font-semibold tracking-tight text-navy">
                    Seu feedback · {rotuloQuadrimestre(rodada.numero)} de {rotuloAnoResidencia(rodada.anoResidencia)}
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    Prazo: {isoParaBr(rodada.prazo)} ·{" "}
                    {pendentes === 0 ? "Você concluiu todos." : `Faltam ${pendentes} de ${lista.length}.`}
                  </p>
                </div>
                <SeloSituacaoFormulario situacao={rodada.situacao} />
              </div>
              <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
                {lista.map((s) => (
                  <li key={s.id}>
                    <Link
                      href={`/desempenho/feedback/${rodada.id}/${s.id}`}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-bg"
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
            </section>
          ))}

          {recebe && (
            <section className="rounded-2xl border border-line bg-surface p-6 shadow-card" aria-labelledby="meu-resultado">
              <h2 id="meu-resultado" className="text-base font-semibold tracking-tight text-navy">
                Seu resultado
                <span className="font-normal text-ink-secondary">
                  {" "}
                  · {rotuloAnoResidencia(ano)}
                  {arquivados ? " · arquivados" : ""}
                </span>
              </h2>
              {meusResultados.length === 0 ? (
                <p className="mt-2 text-sm text-ink-muted">
                  {arquivados
                    ? "Nenhum resultado arquivado neste ano."
                    : "Nenhum feedback finalizado sobre você neste ano. O resultado aparece quando a rodada termina."}
                </p>
              ) : (
                <div className="mt-4 flex flex-col gap-6">
                  {meusResultados.map(({ rodada, resultado }) => (
                    <div key={rodada.id}>
                      <h3 className="mb-2 text-sm font-semibold text-petrol-text">
                        {rotuloQuadrimestre(rodada.numero)} · {rotuloAnoResidencia(rodada.anoResidencia)}
                      </h3>
                      <ResultadoFeedback
                        dimensoes={rodada.perguntas.map((p) => p.titulo)}
                        resultado={resultado}
                        notaMinima={parametros.notaMinima}
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {coordenacao && (
          <div className="flex flex-col gap-6">
            <Cartao titulo={`Abrir Feedback · ${rotuloAnoResidencia(ano)}`}>
              <FormularioAbrirRodada
                  key={ano}
                  tipo="FEEDBACK"
                  opcoes={disponiveis.map((q) => ({
                    valor: chaveQuadrimestre(q.anoResidencia, q.numero),
                    rotulo: `${rotuloQuadrimestre(q.numero)} · ${rotuloAnoResidencia(q.anoResidencia)}`,
                  }))}
                />
            </Cartao>
            <Cartao titulo={arquivados ? `Arquivados · ${rotuloAnoResidencia(ano)}` : `Acompanhamento · ${rotuloAnoResidencia(ano)}`}>
              {progresso.length === 0 && (
                <p className="text-ink-muted">
                  {arquivados ? "Nenhum Feedback arquivado neste ano." : "Nenhum Feedback neste ano."}
                </p>
              )}
              <ul className="flex flex-col gap-3">
                {progresso.map(({ rodada, progresso: p }) => (
                  <li key={rodada.id} className="rounded-xl border border-line p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium text-navy">
                          {rotuloQuadrimestre(rodada.numero)} · {rotuloAnoResidencia(rodada.anoResidencia)}
                        </p>
                        <p className="text-xs text-ink-muted">
                          Prazo {isoParaBr(rodada.prazo)} · formulário versão {rodada.versao}
                        </p>
                      </div>
                      <SeloSituacaoFormulario situacao={rodada.situacao} />
                    </div>
                    <p className="mt-2 text-xs text-ink-secondary">
                      {p.feitas} de {p.esperadas} respostas
                    </p>
                    <Link
                      href={`/desempenho/feedback/${rodada.id}/resultado`}
                      className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-petrol-text hover:underline"
                    >
                      {rodada.finalizada ? "Ver resultados" : "Acompanhar"}
                      <ChevronRight size={16} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Cartao>
          </div>
        )}
      </div>
    </>
  );
}
