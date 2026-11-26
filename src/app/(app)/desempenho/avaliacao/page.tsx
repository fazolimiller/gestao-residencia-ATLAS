import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { hojeBrasil, isoParaBr } from "@/lib/datas";
import { ANOS_RESIDENTE, chaveQuadrimestre } from "@/lib/desempenho/notas";
import { participantesDaAvaliacao, rodadasDoTipo } from "@/lib/desempenho/rodadas-consultas";
import {
  anosOferecidos,
  NUMEROS_QUADRIMESTRE,
  quadrimestreDaData,
  rotuloAnoResidencia,
  rotuloQuadrimestre,
} from "@/lib/desempenho/regras";
import { podeFazer } from "@/lib/rbac/permissoes";
import { db } from "@/lib/db";
import { CabecalhoPagina, Cartao } from "@/components/ui/cabecalho-pagina";
import { SeloResposta, SeloSituacaoFormulario, type SituacaoResposta } from "@/components/desempenho/selos";
import { FormularioAbrirRodada } from "@/components/desempenho/abrir-rodada";

import { escolherAno, filtrarRodadas } from "@/lib/desempenho/rodadas";
import { SeletorAnoResultados } from "@/components/desempenho/seletor-ano";

export const metadata: Metadata = { title: "Avaliação" };

export default async function Avaliacao({ searchParams }: PageProps<"/desempenho/avaliacao">) {
  const usuario = await exigirPermissao("desempenho.avaliar");
  const coordenacao = podeFazer(usuario.perfil, "desempenho.gerenciar");
  const hoje = hojeBrasil();

  const rodadas = await rodadasDoTipo("EVALUATION", hoje);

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
  const abertas = rodadas.filter((r) => !r.finalizada);

  // Minhas avaliações nas rodadas abertas.
  const minhas = await Promise.all(
    abertas.map(async (rodada) => {
      const [{ residentes }, respostas] = await Promise.all([
        participantesDaAvaliacao(rodada, hoje),
        db.formResponse.findMany({
          where: { roundId: rodada.id, respondentId: usuario.id },
          select: { targetId: true, skipped: true },
        }),
      ]);
      const porAlvo = new Map(respostas.map((r) => [r.targetId, r.skipped]));
      const lista = residentes.map((r) => {
        const situacao: SituacaoResposta = !porAlvo.has(r.id)
          ? "pendente"
          : porAlvo.get(r.id)
            ? "nao_avaliado"
            : "respondida";
        return { ...r, situacao };
      });
      return { rodada, lista, pendentes: lista.filter((l) => l.situacao === "pendente").length };
    }),
  );

  // Coordenação: progresso de cada rodada e quadrimestres que ainda podem ser abertos.
  const progresso = coordenacao
    ? await Promise.all(visiveis.map(async (r) => ({ rodada: r, ...(await participantesDaAvaliacao(r, hoje)) })))
    : [];
  const jaAbertos = new Set(rodadas.map((r) => chaveQuadrimestre(r.anoResidencia, r.numero)));
  // Quadrimestres do ano escolhido que ainda não têm esta rodada.
  const disponiveis = NUMEROS_QUADRIMESTRE.map((numero) => ({ anoResidencia: ano, numero })).filter(
    (q) => !jaAbertos.has(chaveQuadrimestre(q.anoResidencia, q.numero)),
  );

  return (
    <>
      <CabecalhoPagina
        titulo="Avaliação"
        descricao="Preceptores e coordenação avaliam cada residente no quadrimestre. As avaliações geram a nota Ético-profissional. Cada um vê só as avaliações que fez."
      />

      {coordenacao && (
        <SeletorAnoResultados
          base="/desempenho/avaliacao"
          anos={anos}
          ano={ano}
          arquivados={arquivados}
          quantidadeArquivadas={quantidadeArquivadas}
        />
      )}

      <div className={`grid gap-6 ${coordenacao ? "xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : ""}`}>
        <div className="flex flex-col gap-6">
          {minhas.length === 0 && (
            <Cartao titulo="Suas avaliações">
              <p className="text-ink-muted">Nenhuma avaliação aberta no momento.</p>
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
                    Suas avaliações · {rotuloQuadrimestre(rodada.numero)} de {rotuloAnoResidencia(rodada.anoResidencia)}
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    Prazo: {isoParaBr(rodada.prazo)} ·{" "}
                    {pendentes === 0 ? "Você concluiu todas." : `Faltam ${pendentes} de ${lista.length}.`}
                  </p>
                </div>
                <SeloSituacaoFormulario situacao={rodada.situacao} />
              </div>
              {ANOS_RESIDENTE.map((ano) => {
                const doAno = lista.filter((l) => l.anoResidente === ano && l.id !== usuario.id);
                if (doAno.length === 0) return null;
                return (
                  <div key={ano} className="mt-4">
                    <p className="pb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">{ano}</p>
                    <ul className="divide-y divide-line rounded-xl border border-line">
                      {doAno.map((r) => (
                        <li key={r.id}>
                          <Link
                            href={`/desempenho/avaliacao/${rodada.id}/${r.id}`}
                            className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-bg"
                          >
                            <span className="font-medium text-navy">{r.nome}</span>
                            <span className="flex items-center gap-2">
                              <SeloResposta situacao={r.situacao} />
                              <ChevronRight size={16} className="text-ink-muted" aria-hidden="true" />
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </section>
          ))}
        </div>

        {coordenacao && (
          <div className="flex flex-col gap-6">
            <Cartao titulo={`Abrir Avaliação · ${rotuloAnoResidencia(ano)}`}>
              <FormularioAbrirRodada
                  key={ano}
                  tipo="EVALUATION"
                  opcoes={disponiveis.map((q) => ({
                    valor: chaveQuadrimestre(q.anoResidencia, q.numero),
                    rotulo: `${rotuloQuadrimestre(q.numero)} · ${rotuloAnoResidencia(q.anoResidencia)}`,
                  }))}
                />
            </Cartao>
            <Cartao titulo={arquivados ? `Arquivadas · ${rotuloAnoResidencia(ano)}` : `Acompanhamento · ${rotuloAnoResidencia(ano)}`}>
              {progresso.length === 0 && (
                <p className="text-ink-muted">
                  {arquivados ? "Nenhuma Avaliação arquivada neste ano." : "Nenhuma Avaliação neste ano."}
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
                    <div className="mt-3">
                      <div className="mb-1 flex justify-between text-xs text-ink-secondary">
                        <span>Respostas</span>
                        <span>
                          {p.feitas} de {p.esperadas}
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label="Respostas recebidas"
                        aria-valuemin={0}
                        aria-valuemax={p.esperadas}
                        aria-valuenow={p.feitas}
                        className="h-1.5 overflow-hidden rounded-full bg-bg"
                      >
                        <div
                          className="h-full rounded-full bg-petrol"
                          style={{ width: `${p.esperadas ? Math.round((p.feitas / p.esperadas) * 100) : 0}%` }}
                        />
                      </div>
                    </div>
                    <Link
                      href={`/desempenho/avaliacao/${rodada.id}/resultado`}
                      className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-petrol-text hover:underline"
                    >
                      {rodada.finalizada
                        ? rodada.notasPublicadasEm
                          ? "Ver notas publicadas"
                          : "Conferir e publicar notas"
                        : "Acompanhar"}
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
