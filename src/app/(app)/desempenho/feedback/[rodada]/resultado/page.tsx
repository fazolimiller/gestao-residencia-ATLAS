import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { formatarData, hojeBrasil, isoParaBr } from "@/lib/datas";
import {
  carregarRodada,
  dimensoesDaRodada,
  participantesDoFeedback,
  respostasParaJulgar,
  resultadosAnonimos,
} from "@/lib/desempenho/rodadas-consultas";
import { obterParametros } from "@/lib/desempenho/consultas";
import { abaixoDoMinimo, formatarNota } from "@/lib/desempenho/regras";
import { motivoParaNaoFinalizarFeedback, resultadoFeedback, resumoJulgamento } from "@/lib/desempenho/rodadas";
import { etapasDoFeedback, filtrarRespostas, hrefFiltro, lerFiltroJulgamento, type FiltroSituacao } from "@/lib/desempenho/julgamento";
import { ROTULO_PERFIL } from "@/lib/rbac/permissoes";
import { arquivarRodada, finalizarRodada } from "@/server/rodadas-acoes";
import { CabecalhoPagina, Cartao } from "@/components/ui/cabecalho-pagina";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { SeloSituacaoFormulario } from "@/components/desempenho/selos";
import { BotaoExcluirRodada } from "@/components/desempenho/acoes-cartao";
import { ResultadoFeedback } from "@/components/desempenho/resultado-feedback";
import { AcoesJulgamento, AprovarEmLote, ConteudoResposta, textosDaResposta } from "@/components/desempenho/julgamento-feedback";
import { EtapasFeedback, NumerosJulgamento } from "@/components/desempenho/etapas-feedback";
import { FiltrosJulgamento } from "@/components/desempenho/filtros-julgamento";
import { LinhaResposta } from "@/components/desempenho/linha-resposta";

export const metadata: Metadata = { title: "Resultado do Feedback" };

export default async function ResultadoFeedbackPagina({ params, searchParams }: PageProps<"/desempenho/feedback/[rodada]/resultado">) {
  await exigirPermissao("desempenho.gerenciar");
  const hoje = hojeBrasil();
  const rodada = await carregarRodada((await params).rodada, hoje);
  if (!rodada || rodada.tipo !== "FEEDBACK") notFound();

  const [{ residentes, staff, progresso }, resultados, parametros, paraJulgar] = await Promise.all([
    participantesDoFeedback(rodada, hoje),
    resultadosAnonimos(rodada),
    obterParametros(),
    respostasParaJulgar(rodada),
  ]);
  const porAlvo = new Map(resultados.map((r) => [r.alvo, r]));
  const dimensoes = dimensoesDaRodada(rodada);
  const julgamento = resumoJulgamento(paraJulgar.map((r) => r.julgamento));
  const motivoBloqueio = motivoParaNaoFinalizarFeedback(julgamento.aguardando);
  // Numeração estável das respostas (ordem de chegada), sem nada que identifique quem respondeu.
  const numeroDaResposta = new Map(paraJulgar.map((r, i) => [r.id, i + 1]));
  const pendentes = residentes.filter((r) => (progresso.faltamPorRespondente.get(r.id) ?? 0) > 0);
  const nomeDoStaff = new Map(staff.map((s) => [s.id, s.nome]));

  // Lista de julgamento: uma linha por resposta, com a nota geral dela e o começo do texto.
  const linhas = paraJulgar.map((r) => {
    const textos = textosDaResposta(r, rodada.perguntas);
    const notas = rodada.perguntas.flatMap((p, i) => (p.tipo === "nota" ? [r.itens[i].nota] : []));
    return {
      resposta: r,
      alvo: r.alvo,
      julgamento: r.julgamento,
      numero: numeroDaResposta.get(r.id)!,
      geral: resultadoFeedback([{ notas }], notas.length).geral,
      trecho: textos[0]?.texto ?? null,
      temTexto: textos.length > 0,
    };
  });
  const comRespostas = staff
    .filter((s) => linhas.some((l) => l.alvo === s.id))
    .map((s) => ({ id: s.id, nome: s.nome, aguardando: linhas.filter((l) => l.alvo === s.id && l.julgamento === "PENDING").length }));
  // Anônimo: sem filtro por quem respondeu.
  const filtro = lerFiltroJulgamento(await searchParams, julgamento.aguardando, comRespostas.map((s) => s.id));
  const visiveis = filtrarRespostas(linhas, filtro);
  const contagem = Object.fromEntries(
    (["PENDING", "APPROVED", "INVALIDATED", "ALL"] as FiltroSituacao[]).map((sit) => [sit, filtrarRespostas(linhas, { ...filtro, situacao: sit }).length]),
  ) as Record<FiltroSituacao, number>;
  const etapas = etapasDoFeedback({
    feitas: progresso.feitas,
    esperadas: progresso.esperadas,
    recebidas: linhas.length,
    aguardando: julgamento.aguardando,
    finalizada: rodada.finalizada,
    prazoVencido: hoje > rodada.prazo,
  });
  const base = `/desempenho/feedback/${rodada.id}/resultado`;
  const aguardandoVisiveis = visiveis.filter((l) => l.julgamento === "PENDING").map((l) => l.resposta.id);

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
        descricao={`Prazo ${isoParaBr(rodada.prazo)} · formulário versão ${rodada.versao}. O questionário é anônimo: nenhuma tela mostra quem respondeu. Aprove ou invalide cada resposta; só as aprovadas entram no resultado, que cada preceptor vê depois que a coordenação finalizar.`}
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <SeloSituacaoFormulario situacao={rodada.situacao} />
        {!rodada.finalizada &&
          (motivoBloqueio ? (
            <span className="inline-flex flex-col items-start gap-1">
              <button
                type="button"
                disabled
                aria-describedby="motivo-finalizar"
                className="cursor-not-allowed rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-ink-muted"
              >
                Finalizar
              </button>
              <span id="motivo-finalizar" className="text-xs text-ink-secondary">
                {motivoBloqueio}
              </span>
            </span>
          ) : (
            <BotaoAcao
              acao={finalizarRodada.bind(null, rodada.id)}
              rotulo="Finalizar"
              variante="secundario"
              tituloConfirmacao="Finalizar o Feedback?"
              confirmacao="Ninguém mais poderá responder e os julgamentos não mudam mais. Cada preceptor passa a ver o próprio resultado: notas e respostas abertas das respostas aprovadas."
            />
          ))}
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
            tipo="FEEDBACK"
            rodadaId={rodada.id}
            rotuloPeriodo={rodada.rotulo}
            destino="/desempenho/feedback"
          />
        </span>
      </div>

      <section aria-label="Andamento do Feedback" className="mb-6 flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 shadow-card">
        <EtapasFeedback etapas={etapas} />
        <NumerosJulgamento
          aguardando={julgamento.aguardando}
          aprovadas={julgamento.aprovadas}
          invalidadas={julgamento.invalidadas}
          extra={{ valor: pendentes.length, rotulo: pendentes.length === 1 ? "residente com pendência" : "residentes com pendência" }}
          href={(situacao) => `${hrefFiltro(base, { ...filtro, situacao })}#julgamento`}
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <section id="julgamento" aria-labelledby="titulo-julgamento" className="scroll-mt-4 rounded-2xl border border-line bg-surface p-6 shadow-card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 id="titulo-julgamento" className="text-base font-semibold tracking-tight text-navy">
                  {rodada.finalizada ? "Respostas julgadas" : "Julgamento das respostas"}
                </h2>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-secondary">
                  Só as aprovadas entram no resultado. Invalidar descarta o formulário inteiro; ele fica guardado e marcado,
                  visível só para a coordenação. Abra uma resposta para ver tudo o que foi marcado e escrito.
                </p>
              </div>
            </div>
            {linhas.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-ink-muted">
                Nenhuma resposta ainda.
              </p>
            ) : (
              <div className="mt-4">
                <FiltrosJulgamento
                  base={base}
                  filtro={filtro}
                  contagem={contagem}
                  pessoas={comRespostas}
                  rotuloPessoa="Pessoa avaliada"
                  todasPessoas="Todo o staff"
                />
                <div className="mb-2 mt-4 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-ink-muted" aria-live="polite">
                    {visiveis.length} {visiveis.length === 1 ? "resposta" : "respostas"}
                  </p>
                  {!rodada.finalizada && (
                    <AprovarEmLote
                      rodadaId={rodada.id}
                      ids={aguardandoVisiveis}
                      descricao="Serão aprovadas as respostas desta lista (com os filtros escolhidos) que aguardam julgamento."
                    />
                  )}
                </div>
                {visiveis.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-ink-secondary">
                    {filtro.situacao === "PENDING" ? "Nada aguardando julgamento com esses filtros." : "Nenhuma resposta com esses filtros."}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {visiveis.map((l) => {
                      const nome = nomeDoStaff.get(l.alvo) ?? "Staff";
                      return (
                        <li key={l.resposta.id}>
                          <LinhaResposta
                            id={l.resposta.id}
                            rotulo={`Resposta ${l.numero}, sobre ${nome}`}
                            marcador={l.numero}
                            titulo={nome}
                            subtitulo={`Resposta ${l.numero} · anônima`}
                            nota={
                              l.geral === null
                                ? null
                                : { texto: formatarNota(l.geral), legenda: "geral", baixa: abaixoDoMinimo(l.geral, parametros.notaMinima) }
                            }
                            trecho={l.trecho}
                            julgamento={l.julgamento}
                            lateral={<AcoesJulgamento resposta={l.resposta} rotulo={`a resposta ${l.numero}`} aberta={!rodada.finalizada} />}
                          >
                            <ConteudoResposta resposta={l.resposta} perguntas={rodada.perguntas} />
                          </LinhaResposta>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </section>

          <Cartao titulo={rodada.finalizada ? "Comparativo" : "Comparativo (prévia, só respostas aprovadas)"}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <caption className="sr-only">Nota de cada pergunta por pessoa do staff, de 0 a 10</caption>
                <thead className="border-b border-line text-xs text-ink-secondary">
                  <tr>
                    <th scope="col" className="py-2 pr-3 font-medium">Staff</th>
                    {dimensoes.map((d, i) => (
                      <th key={`${i}-${d.titulo}`} scope="col" className="px-2 py-2 text-right font-medium">
                        {d.titulo}
                      </th>
                    ))}
                    <th scope="col" className="px-2 py-2 text-right font-semibold text-navy">Geral</th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">Aprovadas</th>
                  </tr>
                </thead>
                <tbody>
                  {staff.map((s) => {
                    const r = porAlvo.get(s.id);
                    return (
                      <tr key={s.id} className="border-b border-line last:border-0">
                        <th scope="row" className="py-2 pr-3 text-left font-medium text-navy">
                          {s.nome} <span className="text-xs font-normal text-ink-muted">({ROTULO_PERFIL[s.papel]})</span>
                        </th>
                        {dimensoes.map((d, i) => {
                          const m = r?.medias[i] ?? null;
                          return (
                            <td key={`${i}-${d.titulo}`} className={`px-2 py-2 text-right tabular-nums ${m !== null && abaixoDoMinimo(m, parametros.notaMinima) ? "font-semibold text-danger" : ""}`}>
                              {m === null ? "—" : formatarNota(m)}
                            </td>
                          );
                        })}
                        <td
                          className={`px-2 py-2 text-right font-semibold tabular-nums ${
                            r?.geral != null && abaixoDoMinimo(r.geral, parametros.notaMinima) ? "text-danger" : "text-navy"
                          }`}
                        >
                          {r?.geral == null ? "—" : formatarNota(r.geral)}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">{r?.respostas ?? 0}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Cartao>

          <Cartao titulo="Resultado por pessoa">
            <ul className="flex flex-col gap-2">
              {staff.map((s) => {
                const r = porAlvo.get(s.id);
                return (
                  <li key={s.id}>
                    <details className="rounded-xl border border-line px-4 py-2.5">
                      <summary className="cursor-pointer text-sm font-medium text-navy">
                        {s.nome}{" "}
                        <span className="font-normal text-ink-muted">
                          · {r ? `${r.respostas} aprovada(s), ${r.abertas.reduce((n, a) => n + a.textos.length, 0)} texto(s)` : "sem respostas"}
                        </span>
                      </summary>
                      <div className="pt-3">
                        {r ? (
                          <ResultadoFeedback dimensoes={dimensoes} resultado={r} notaMinima={parametros.notaMinima} coordenacao />
                        ) : (
                          <p className="text-xs text-ink-muted">Ainda sem respostas.</p>
                        )}
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          </Cartao>
        </div>

        <Cartao titulo={rodada.finalizada ? "Não responderam a todos" : "Residentes com pendência"}>
          {pendentes.length === 0 ? (
            <p className="text-success">Todos os residentes responderam.</p>
          ) : (
            <ul className="divide-y divide-line">
              {pendentes.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                  <span>
                    <span className="font-medium text-navy">{r.nome}</span>{" "}
                    <span className="text-xs text-ink-muted">· {r.anoResidente}</span>
                  </span>
                  <span className="whitespace-nowrap text-xs font-semibold text-warning">
                    Faltam {progresso.faltamPorRespondente.get(r.id)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-ink-muted">Mostra só quem ainda não respondeu, nunca o que cada um respondeu.</p>
        </Cartao>
      </div>
    </>
  );
}
