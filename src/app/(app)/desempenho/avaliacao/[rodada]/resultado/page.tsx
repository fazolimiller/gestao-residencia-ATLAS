import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Lock } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { formatarData, hojeBrasil, isoParaBr } from "@/lib/datas";
import { obterParametros } from "@/lib/desempenho/consultas";
import {
  avaliacoesParaJulgar,
  calcularNotasEticas,
  carregarRodada,
  copiasPossiveis,
  participantesDaAvaliacao,
} from "@/lib/desempenho/rodadas-consultas";
import { abaixoDoMinimo, formatarNota } from "@/lib/desempenho/regras";
import { julgamentoAberto, mediaDaResposta, motivoParaNaoPublicarNotas, resumoJulgamento } from "@/lib/desempenho/rodadas";
import { etapasDaAvaliacao, filtrarRespostas, hrefFiltro, lerFiltroJulgamento, type FiltroSituacao } from "@/lib/desempenho/julgamento";
import { iniciais } from "@/lib/nome-curto";
import { ROTULO_PERFIL } from "@/lib/rbac/permissoes";
import { arquivarRodada, copiarMediasAnteriores, finalizarRodada } from "@/server/rodadas-acoes";
import { CabecalhoPagina, Cartao } from "@/components/ui/cabecalho-pagina";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { SeloSituacaoFormulario } from "@/components/desempenho/selos";
import { BotaoExcluirRodada } from "@/components/desempenho/acoes-cartao";
import { AcoesJulgamento, AprovarEmLote, ConteudoAvaliacao } from "@/components/desempenho/julgamento-feedback";
import { EtapasFeedback, NumerosJulgamento } from "@/components/desempenho/etapas-feedback";
import { FiltrosJulgamento } from "@/components/desempenho/filtros-julgamento";
import { LinhaResposta } from "@/components/desempenho/linha-resposta";
import { PublicarNotasEticas } from "./publicar";

export const metadata: Metadata = { title: "Resultado da Avaliação" };

const AVISO_COPIA =
  "Se com isso não restar nenhuma pendência, a rodada é finalizada. Enquanto ela estiver aberta, o preceptor ainda pode responder o formulário, que substitui a cópia.";

export default async function ResultadoAvaliacao({ params, searchParams }: PageProps<"/desempenho/avaliacao/[rodada]/resultado">) {
  await exigirPermissao("desempenho.gerenciar");
  const hoje = hojeBrasil();
  const rodada = await carregarRodada((await params).rodada, hoje);
  if (!rodada || rodada.tipo !== "EVALUATION") notFound();

  const [{ avaliadores, residentes, progresso }, { dividida, linhas: calculadas }, paraJulgar, parametros, copias] = await Promise.all([
    participantesDaAvaliacao(rodada, hoje),
    calcularNotasEticas(rodada, hoje),
    avaliacoesParaJulgar(rodada),
    obterParametros(),
    rodada.finalizada ? [] : copiasPossiveis(rodada, hoje),
  ]);
  const nomeAvaliador = new Map(avaliadores.map((a) => [a.id, a.nome]));
  const nomeResidente = new Map(residentes.map((r) => [r.id, `${r.nome} · ${r.anoResidente}`]));
  const julgamento = resumoJulgamento(paraJulgar.map((r) => r.julgamento));
  const podeJulgar = julgamentoAberto({ tipo: "EVALUATION", finalizada: rodada.finalizada, arquivada: rodada.arquivadaEm !== null });
  const bloqueioPublicar = motivoParaNaoPublicarNotas(julgamento.aguardando);
  const avaliadoresPendentes = avaliadores.filter((a) => (progresso.faltamPorRespondente.get(a.id) ?? 0) > 0);

  // Lista de julgamento: uma linha por avaliação, com a média dela e o começo do comentário.
  const linhas = paraJulgar.map((r) => ({
    resposta: r,
    alvo: r.alvo,
    autor: r.autor,
    julgamento: r.julgamento,
    media: mediaDaResposta({
      mantida: r.mantida?.media ?? null,
      notas: rodada.perguntas.flatMap((p, i) => (p.tipo === "nota" && r.itens[i].nota !== null ? [r.itens[i].nota!] : [])),
    }),
    trecho: r.comentario,
    temTexto: Boolean(r.comentario),
  }));
  const contarAguardando = (chave: "alvo" | "autor", id: string) =>
    linhas.filter((l) => l[chave] === id && l.julgamento === "PENDING").length;
  const residentesComAvaliacoes = residentes
    .filter((r) => linhas.some((l) => l.alvo === r.id))
    .map((r) => ({ id: r.id, nome: `${r.nome} (${r.anoResidente})`, aguardando: contarAguardando("alvo", r.id) }));
  const autores = avaliadores
    .filter((a) => linhas.some((l) => l.autor === a.id))
    .map((a) => ({ id: a.id, nome: a.nome, aguardando: contarAguardando("autor", a.id) }));
  const filtro = lerFiltroJulgamento(
    await searchParams,
    julgamento.aguardando,
    residentesComAvaliacoes.map((r) => r.id),
    autores.map((a) => a.id),
  );
  const visiveis = filtrarRespostas(linhas, filtro);
  const contagem = Object.fromEntries(
    (["PENDING", "APPROVED", "INVALIDATED", "ALL"] as FiltroSituacao[]).map((sit) => [sit, filtrarRespostas(linhas, { ...filtro, situacao: sit }).length]),
  ) as Record<FiltroSituacao, number>;
  const aguardandoVisiveis = visiveis.filter((l) => l.julgamento === "PENDING").map((l) => l.resposta.id);
  const etapas = etapasDaAvaliacao({
    feitas: progresso.feitas,
    esperadas: progresso.esperadas,
    recebidas: linhas.length,
    aguardando: julgamento.aguardando,
    finalizada: rodada.finalizada,
    publicada: rodada.notasPublicadasEm !== null,
    prazoVencido: hoje > rodada.prazo,
  });
  const base = `/desempenho/avaliacao/${rodada.id}/resultado`;
  const aguardandoPorResidente = new Map(residentes.map((r) => [r.id, contarAguardando("alvo", r.id)]));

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
        titulo={`Avaliação · ${rodada.rotulo}`}
        descricao={`Prazo ${isoParaBr(rodada.prazo)} · formulário versão ${rodada.versao}. Aprove ou invalide cada avaliação dos preceptores; as da coordenação já entram aprovadas. ${dividida ? "Prática (provisória) = perguntas psicomotoras; Ético-profissional = as demais; cada nota é a" : "Nota Ético-profissional ="} média ponderada das avaliações aprovadas (coordenação ×${parametros.pesoCoordenador}, preceptor ×${parametros.pesoPreceptor}), de 1 a 10.`}
      />

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <SeloSituacaoFormulario situacao={rodada.situacao} />
        {!rodada.finalizada && (
          <BotaoAcao
            acao={finalizarRodada.bind(null, rodada.id)}
            rotulo="Finalizar agora"
            variante="secundario"
            tituloConfirmacao="Finalizar a Avaliação?"
            confirmacao="Ninguém mais poderá responder. O julgamento continua aberto; depois de julgar tudo, você confere e publica as notas no Histórico."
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
                : "Os resultados saem das listas de resultados ativos (inclusive do resultado de cada pessoa) e ficam no filtro Arquivados. O julgamento não muda mais enquanto estiver arquivada. Nada é apagado."
            }
          />
        )}
        {rodada.arquivadaEm && (
          <span className="rounded-full bg-bg px-2.5 py-1 text-xs font-semibold text-ink-secondary">
            Arquivada em {formatarData(rodada.arquivadaEm)}
          </span>
        )}
        {rodada.notasPublicadasEm && (
          <span className="inline-flex items-center gap-1.5 text-sm text-success">
            <CheckCircle2 size={16} aria-hidden="true" />
            Notas publicadas no Histórico em {formatarData(rodada.notasPublicadasEm)}
          </span>
        )}
        <span className="sm:ml-auto">
          <BotaoExcluirRodada
            tipo="EVALUATION"
            rodadaId={rodada.id}
            rotuloPeriodo={rodada.rotulo}
            destino="/desempenho/avaliacao"
          />
        </span>
      </div>

      <section aria-label="Andamento da Avaliação" className="mb-6 flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 shadow-card">
        <EtapasFeedback etapas={etapas} rotulo="Etapas da Avaliação" />
        <NumerosJulgamento
          aguardando={julgamento.aguardando}
          aprovadas={julgamento.aprovadas}
          invalidadas={julgamento.invalidadas}
          extra={{
            valor: avaliadoresPendentes.length,
            rotulo: avaliadoresPendentes.length === 1 ? "avaliador com pendência" : "avaliadores com pendência",
          }}
          href={(situacao) => `${hrefFiltro(base, { ...filtro, situacao })}#julgamento`}
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <section id="julgamento" aria-labelledby="titulo-julgamento" className="scroll-mt-4 rounded-2xl border border-line bg-surface p-6 shadow-card">
            <h2 id="titulo-julgamento" className="text-base font-semibold tracking-tight text-navy">
              Julgamento das avaliações
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-secondary">
              Só as aprovadas entram {dividida ? "nas notas" : "na nota Ético-profissional"} e no que o residente vê (médias por pergunta e comentários, sem
              autor). Invalidar descarta a avaliação inteira; ela fica guardada e marcada, visível só para a coordenação. Se o
              preceptor alterar a avaliação, ela volta a aguardar.
            </p>
            {linhas.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-ink-muted">
                Nenhuma avaliação ainda.
              </p>
            ) : (
              <div className="mt-4">
                <FiltrosJulgamento
                  base={base}
                  filtro={filtro}
                  contagem={contagem}
                  pessoas={residentesComAvaliacoes}
                  rotuloPessoa="Residente"
                  todasPessoas="Todos os residentes"
                  autores={autores}
                />
                <div className="mb-2 mt-4 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-ink-muted" aria-live="polite">
                    {visiveis.length} {visiveis.length === 1 ? "avaliação" : "avaliações"}
                  </p>
                  {podeJulgar && (
                    <AprovarEmLote
                      rodadaId={rodada.id}
                      ids={aguardandoVisiveis}
                      descricao="Serão aprovadas as avaliações desta lista (com os filtros escolhidos) que aguardam julgamento."
                    />
                  )}
                </div>
                {visiveis.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-ink-secondary">
                    {filtro.situacao === "PENDING" ? "Nada aguardando julgamento com esses filtros." : "Nenhuma avaliação com esses filtros."}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {visiveis.map((l) => {
                      const autor = nomeAvaliador.get(l.autor) ?? "Avaliador inativo";
                      const residente = nomeResidente.get(l.alvo) ?? "Residente";
                      return (
                        <li key={l.resposta.id}>
                          <LinhaResposta
                            id={l.resposta.id}
                            rotulo={`Avaliação de ${autor} para ${residente}`}
                            marcador={iniciais(autor)}
                            titulo={residente}
                            subtitulo={
                              <>
                                por {autor} <span className="text-ink-muted">({ROTULO_PERFIL[l.resposta.papel]})</span>
                                {l.resposta.mantida && (
                                  <span className="text-ink-muted">
                                    {l.resposta.mantida.pelaCoordenacao ? " · média copiada pela coordenação" : " · média mantida"}
                                  </span>
                                )}
                              </>
                            }
                            nota={
                              l.media === null
                                ? null
                                : { texto: formatarNota(l.media), legenda: "média", baixa: abaixoDoMinimo(l.media, parametros.notaMinima) }
                            }
                            trecho={l.trecho}
                            julgamento={l.julgamento}
                            lateral={
                              <AcoesJulgamento
                                resposta={l.resposta}
                                rotulo={`a avaliação de ${autor} para ${residente}`}
                                aberta={podeJulgar}
                                tipo="EVALUATION"
                              />
                            }
                          >
                            <ConteudoAvaliacao resposta={l.resposta} perguntas={rodada.perguntas} autor={autor} />
                          </LinhaResposta>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </section>

          <Cartao titulo={dividida ? "Notas Prática (provisória) e Ético-profissional" : "Notas Ético-profissional"}>
            {parametros.praticaDaAvaliacao && !dividida && (
              <p className="mb-4 rounded-xl bg-bg px-3.5 py-2.5 text-[13px] text-ink-secondary">
                A Prática provisória está ligada, mas o formulário desta Avaliação não tem uma seção psicomotora e outra parte. Por
                isso, todas as perguntas geram só a nota Ético-profissional.
              </p>
            )}
            {rodada.finalizada && !bloqueioPublicar ? (
              <>
                <PublicarNotasEticas
                  rodadaId={rodada.id}
                  dividida={dividida}
                  jaPublicadas={rodada.notasPublicadasEm !== null}
                  notaMinima={parametros.notaMinima}
                  linhas={calculadas.map((c) => ({
                    id: c.residente.id,
                    nome: c.residente.nome,
                    anoResidente: c.residente.anoResidente,
                    avaliacoes: c.avaliacoes,
                    nota: c.nota,
                    pratica: c.pratica,
                    praticaAtual: c.residente.notas?.pratica ?? null,
                    praticaAtualDaAvaliacao: c.residente.praticaDaAvaliacao,
                  }))}
                />
                {rodada.notasPublicadasEm && (
                  <p className="mt-3 text-xs text-ink-muted">
                    Mudou algum julgamento depois da publicação? Publique de novo para atualizar a nota no Histórico.
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="mb-4 flex items-start gap-2 rounded-xl bg-bg px-3.5 py-2.5 text-[13px] text-ink-secondary">
                  <Lock size={15} className="mt-0.5 shrink-0 text-ink-muted" aria-hidden="true" />
                  <span>
                    Prévia das notas, só com as avaliações aprovadas.{" "}
                    {!rodada.finalizada
                      ? "A publicação no Histórico fica disponível quando a Avaliação for finalizada e tudo estiver julgado."
                      : bloqueioPublicar}
                  </span>
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[480px] text-left text-sm">
                    <caption className="sr-only">Prévia das notas de cada residente</caption>
                    <thead className="border-b border-line text-xs text-ink-secondary">
                      <tr>
                        <th scope="col" className="py-2 pr-3 font-medium">Residente</th>
                        <th scope="col" className="px-2 py-2 text-right font-medium">Aprovadas</th>
                        <th scope="col" className="px-2 py-2 text-right font-medium">Aguardando</th>
                        {dividida && <th scope="col" className="px-2 py-2 text-right font-medium">Prática prévia</th>}
                        <th scope="col" className="px-2 py-2 text-right font-medium">{dividida ? "Ético-profissional prévia" : "Nota prévia"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {calculadas.map((c) => {
                        const aguardando = aguardandoPorResidente.get(c.residente.id) ?? 0;
                        return (
                          <tr key={c.residente.id} className="border-b border-line last:border-0">
                            <th scope="row" className="py-2 pr-3 text-left font-medium text-navy">
                              {c.residente.nome} <span className="font-normal text-ink-muted">· {c.residente.anoResidente}</span>
                            </th>
                            <td className="px-2 py-2 text-right tabular-nums">{c.avaliacoes}</td>
                            <td className="px-2 py-2 text-right tabular-nums">
                              {aguardando > 0 ? (
                                <Link
                                  href={`${hrefFiltro(base, { situacao: "PENDING", alvo: c.residente.id, autor: "", texto: "" })}#julgamento`}
                                  scroll={false}
                                  className="font-semibold text-warning underline-offset-2 hover:underline"
                                >
                                  {aguardando}
                                  <span className="sr-only"> aguardando: julgar as de {c.residente.nome}</span>
                                </Link>
                              ) : (
                                <span className="text-ink-muted">0</span>
                              )}
                            </td>
                            {dividida && (
                              <td
                                className={`px-2 py-2 text-right font-semibold tabular-nums ${
                                  c.pratica !== null && abaixoDoMinimo(c.pratica, parametros.notaMinima) ? "text-danger" : "text-navy"
                                }`}
                              >
                                {c.pratica === null ? <span className="font-normal text-ink-muted">sem nota</span> : formatarNota(c.pratica)}
                              </td>
                            )}
                            <td
                              className={`px-2 py-2 text-right font-semibold tabular-nums ${
                                c.nota !== null && abaixoDoMinimo(c.nota, parametros.notaMinima) ? "text-danger" : "text-navy"
                              }`}
                            >
                              {c.nota === null ? <span className="font-normal text-ink-muted">sem nota</span> : formatarNota(c.nota)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </Cartao>
        </div>

        <Cartao titulo="Avaliadores">
          {copias.length > 0 && (
            <div className="mb-3 rounded-xl bg-bg px-3.5 py-3">
              <p className="mb-2 text-xs leading-relaxed text-ink-secondary">
                Copie a média que cada preceptor deu na avaliação anterior mais recente. Só preenche o que está pendente e já entra
                aprovada.
              </p>
              <BotaoAcao
                acao={copiarMediasAnteriores.bind(null, rodada.id, null, null)}
                rotulo={`Copiar de todos (${copias.length})`}
                rotuloAcessivel={`Copiar as notas anteriores de todos os preceptores (${copias.length})`}
                tituloConfirmacao="Copiar as notas anteriores de todos os preceptores?"
                confirmacao={`${copias.length === 1 ? "1 avaliação pendente recebe" : `${copias.length} avaliações pendentes recebem`} a média anterior do próprio preceptor. ${AVISO_COPIA}`}
              />
            </div>
          )}
          <ul className="divide-y divide-line">
            {avaliadores.map((a) => {
              const faltam = progresso.faltamPorRespondente.get(a.id) ?? 0;
              const total = residentes.filter((r) => r.id !== a.id).length;
              const feitas = total - faltam;
              const aguardando = contarAguardando("autor", a.id);
              const copiasDele = copias.filter((c) => c.avaliadorId === a.id);
              return (
                <li key={a.id} className="flex flex-col gap-1.5 py-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate">
                      <span className="font-medium text-navy">{a.nome}</span>{" "}
                      <span className="text-xs text-ink-muted">({ROTULO_PERFIL[a.papel]})</span>
                    </span>
                    {faltam === 0 ? (
                      <span className="whitespace-nowrap text-xs font-semibold text-success">Concluído</span>
                    ) : (
                      <span className="whitespace-nowrap text-xs font-semibold text-warning">Faltam {faltam}</span>
                    )}
                  </div>
                  <span className="h-1.5 overflow-hidden rounded-full bg-bg" aria-hidden="true">
                    <span
                      className={`block h-full rounded-full ${faltam === 0 ? "bg-success" : "bg-petrol"}`}
                      style={{ width: `${total ? (feitas / total) * 100 : 0}%` }}
                    />
                  </span>
                  {aguardando > 0 && (
                    <Link
                      href={`${hrefFiltro(base, { situacao: "PENDING", alvo: "", autor: a.id, texto: "" })}#julgamento`}
                      scroll={false}
                      className="self-start text-xs font-medium text-warning underline-offset-2 hover:underline"
                    >
                      {aguardando === 1 ? "1 avaliação aguarda julgamento" : `${aguardando} avaliações aguardam julgamento`}
                      <span className="sr-only"> de {a.nome}</span>
                    </Link>
                  )}
                  {copiasDele.length > 0 && (
                    <details>
                      <summary className="cursor-pointer text-xs font-medium text-petrol-text">
                        Copiar notas anteriores ({copiasDele.length})<span className="sr-only"> de {a.nome}</span>
                      </summary>
                      <div className="mt-2 flex flex-col gap-2">
                        <BotaoAcao
                          acao={copiarMediasAnteriores.bind(null, rodada.id, a.id, null)}
                          rotulo={`Copiar todas (${copiasDele.length})`}
                          rotuloAcessivel={`Copiar todas as notas anteriores de ${a.nome}`}
                          tituloConfirmacao={`Copiar as notas anteriores de ${a.nome}?`}
                          confirmacao={`Os residentes que ${a.nome} ainda não avaliou recebem a média anterior dada por esse preceptor. ${AVISO_COPIA}`}
                        />
                        <ul className="flex flex-col gap-1.5">
                          {copiasDele.map((c) => (
                            <li key={c.residenteId} className="flex items-center justify-between gap-2 text-xs">
                              <span className="min-w-0">
                                <span className="font-medium text-navy">{c.residente}</span>
                                <span className="block text-ink-muted">{c.anterior.rotulo}</span>
                              </span>
                              <BotaoAcao
                                acao={copiarMediasAnteriores.bind(null, rodada.id, a.id, c.residenteId)}
                                rotulo={`Copiar ${formatarNota(c.anterior.media)}`}
                                rotuloAcessivel={`Copiar a nota ${formatarNota(c.anterior.media)} de ${a.nome} para ${c.residente}`}
                                variante="discreto"
                              />
                            </li>
                          ))}
                        </ul>
                      </div>
                    </details>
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
