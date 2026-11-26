import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { formatarData, hojeBrasil, isoParaBr } from "@/lib/datas";
import { obterParametros } from "@/lib/desempenho/consultas";
import {
  calcularNotasEticas,
  carregarRodada,
  participantesDaAvaliacao,
  respostasDaRodada,
} from "@/lib/desempenho/rodadas-consultas";
import { formatarNota, rotuloAnoResidencia, rotuloQuadrimestre } from "@/lib/desempenho/regras";
import { likertParaNota } from "@/lib/desempenho/rodadas";
import { ROTULO_PERFIL } from "@/lib/rbac/permissoes";
import { arquivarRodada, finalizarRodada } from "@/server/rodadas-acoes";
import { CabecalhoPagina, Cartao } from "@/components/ui/cabecalho-pagina";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { SeloSituacaoFormulario } from "@/components/desempenho/selos";
import { BotaoExcluirRodada } from "@/components/desempenho/acoes-cartao";
import { PublicarNotasEticas } from "./publicar";

export const metadata: Metadata = { title: "Resultado da Avaliação" };

export default async function ResultadoAvaliacao({ params }: PageProps<"/desempenho/avaliacao/[rodada]/resultado">) {
  await exigirPermissao("desempenho.gerenciar");
  const hoje = hojeBrasil();
  const rodada = await carregarRodada((await params).rodada, hoje);
  if (!rodada || rodada.tipo !== "EVALUATION") notFound();

  const [{ avaliadores, progresso }, calculadas, respostas, parametros] = await Promise.all([
    participantesDaAvaliacao(rodada, hoje),
    calcularNotasEticas(rodada, hoje),
    respostasDaRodada(rodada.id),
    obterParametros(),
  ]);
  const nomeAvaliador = new Map(avaliadores.map((a) => [a.id, a.nome]));
  const rotulo = `${rotuloQuadrimestre(rodada.numero)} de ${rotuloAnoResidencia(rodada.anoResidencia)}`;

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
        titulo={`Avaliação · ${rotulo}`}
        descricao={`Prazo ${isoParaBr(rodada.prazo)} · formulário versão ${rodada.versao}. Nota Ético-profissional = média ponderada das avaliações (coordenação ×${parametros.pesoCoordenador}, preceptor ×${parametros.pesoPreceptor}), normalizada de 1 a 5 para 0 a 10 (1 = 0; 3 = 5; 5 = 10).`}
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <SeloSituacaoFormulario situacao={rodada.situacao} />
        <span className="text-sm text-ink-secondary">
          {progresso.feitas} de {progresso.esperadas} respostas
        </span>
        {!rodada.finalizada && (
          <BotaoAcao
            acao={finalizarRodada.bind(null, rodada.id)}
            rotulo="Finalizar agora"
            variante="secundario"
            tituloConfirmacao="Finalizar a Avaliação?"
            confirmacao="Ninguém mais poderá responder. Depois você confere e publica as notas Ético-profissional no Histórico."
          />
        )}
        {rodada.finalizada && (
          <BotaoAcao
            acao={arquivarRodada.bind(null, rodada.id, !rodada.arquivadaEm)}
            rotulo={rodada.arquivadaEm ? "Desarquivar" : "Arquivar resultados"}
            variante="discreto"
            tituloConfirmacao={rodada.arquivadaEm ? "Desarquivar os resultados?" : "Arquivar os resultados?"}
            confirmacao={
              rodada.arquivadaEm
                ? "Os resultados voltam às listas de resultados ativos."
                : "Os resultados saem das listas de resultados ativos (inclusive do resultado de cada pessoa) e ficam no filtro Arquivados. Nada é apagado."
            }
          />
        )}
        {rodada.arquivadaEm && (
          <span className="rounded-full bg-bg px-2.5 py-1 text-xs font-semibold text-ink-secondary">
            Arquivada em {formatarData(rodada.arquivadaEm)}
          </span>
        )}
        <span className="sm:ml-auto">
          <BotaoExcluirRodada
            tipo="EVALUATION"
            rodadaId={rodada.id}
            rotuloQuadrimestre={`${rotuloQuadrimestre(rodada.numero)} de ${rotuloAnoResidencia(rodada.anoResidencia)}`}
            destino="/desempenho/avaliacao"
          />
        </span>
        {rodada.notasPublicadasEm && (
          <span className="text-sm text-success">Notas publicadas no Histórico em {formatarData(rodada.notasPublicadasEm)}.</span>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Cartao titulo="Notas Ético-profissional">
          {rodada.finalizada ? (
            <PublicarNotasEticas
              rodadaId={rodada.id}
              jaPublicadas={rodada.notasPublicadasEm !== null}
              notaMinima={parametros.notaMinima}
              linhas={calculadas.map((c) => ({
                id: c.residente.id,
                nome: c.residente.nome,
                anoResidente: c.residente.anoResidente,
                avaliacoes: c.avaliacoes,
                nota: c.nota,
              }))}
            />
          ) : (
            <p className="mb-4 text-ink-secondary">
              Prévia das notas. A publicação no Histórico fica disponível quando a Avaliação for finalizada.
            </p>
          )}
          <h3 className="mt-6 text-sm font-semibold text-navy">Avaliações recebidas por residente</h3>
          <ul className="mt-2 flex flex-col gap-2">
            {calculadas.map((c) => {
              const doResidente = respostas.filter((r) => r.alvo === c.residente.id);
              return (
                <li key={c.residente.id}>
                  <details className="rounded-xl border border-line px-4 py-2.5">
                    <summary className="flex cursor-pointer items-center justify-between gap-3 text-sm">
                      <span className="font-medium text-navy">
                        {c.residente.nome} <span className="font-normal text-ink-muted">· {c.residente.anoResidente}</span>
                      </span>
                      <span className="tabular-nums text-ink-secondary">
                        {c.nota === null ? "sem nota" : formatarNota(c.nota)} · {c.avaliacoes} avaliação(ões)
                      </span>
                    </summary>
                    {doResidente.length === 0 ? (
                      <p className="py-2 text-xs text-ink-muted">Ainda sem respostas.</p>
                    ) : (
                      <ul className="mt-2 divide-y divide-line text-xs">
                        {doResidente.map((r) => (
                          <li key={r.respondente} className="py-2">
                            <div className="flex justify-between gap-3">
                              <span className="text-navy">
                                {nomeAvaliador.get(r.respondente) ?? "Avaliador inativo"}{" "}
                                <span className="text-ink-muted">({ROTULO_PERFIL[r.papel]})</span>
                              </span>
                              <span className="tabular-nums text-ink-secondary">
                                {r.pulou
                                  ? "Optou por não avaliar"
                                  : `${r.notas.join(" · ")} (média ${formatarNota(r.notas.reduce((a, b) => a + b, 0) / r.notas.length)} de 5 = ${formatarNota(likertParaNota(r.notas.reduce((a, b) => a + b, 0) / r.notas.length))})`}
                              </span>
                            </div>
                            {r.comentario && <p className="mt-1 text-ink-secondary">“{r.comentario}”</p>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </details>
                </li>
              );
            })}
          </ul>
        </Cartao>

        <Cartao titulo="Avaliadores">
          <ul className="divide-y divide-line">
            {avaliadores.map((a) => {
              const faltam = progresso.faltamPorRespondente.get(a.id) ?? 0;
              return (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2">
                  <span>
                    <span className="font-medium text-navy">{a.nome}</span>{" "}
                    <span className="text-xs text-ink-muted">({ROTULO_PERFIL[a.papel]})</span>
                  </span>
                  {faltam === 0 ? (
                    <span className="whitespace-nowrap text-xs font-semibold text-success">Concluído</span>
                  ) : (
                    <span className="whitespace-nowrap text-xs font-semibold text-warning">Faltam {faltam}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </Cartao>
      </div>
    </>
  );
}
