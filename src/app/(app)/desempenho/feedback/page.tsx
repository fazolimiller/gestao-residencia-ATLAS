import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { exigirUsuario } from "@/lib/auth/sessao";
import { hojeBrasil } from "@/lib/datas";
import { obterParametros } from "@/lib/desempenho/consultas";
import {
  carregarRodada,
  participantesDoFeedback,
  resultadosAnonimos,
  rodadasDoTipo,
} from "@/lib/desempenho/rodadas-consultas";
import { escolherAno, filtrarRodadas } from "@/lib/desempenho/rodadas";
import { anosOferecidos, quadrimestreDaData, rotuloAnoResidencia, rotuloQuadrimestre } from "@/lib/desempenho/regras";
import { podeFazer } from "@/lib/rbac/permissoes";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { SeletorAnoResultados } from "@/components/desempenho/seletor-ano";
import { ResultadoFeedback } from "@/components/desempenho/resultado-feedback";
import {
  AbertasEmOutrosAnos,
  CartoesQuadrimestres,
  ParaVoceResponder,
  type ItemParaResponder,
  type RodadaComProgresso,
} from "@/components/desempenho/cartoes-rodada";

export const metadata: Metadata = { title: "Feedback" };

export default async function Feedback({ searchParams }: PageProps<"/desempenho/feedback">) {
  const usuario = await exigirUsuario();
  const responde = podeFazer(usuario.perfil, "desempenho.feedback_responder");
  const recebe = podeFazer(usuario.perfil, "desempenho.feedback_proprio");
  const coordenacao = podeFazer(usuario.perfil, "desempenho.gerenciar");
  if (!responde && !recebe) redirect("/?acesso=negado");

  const hoje = hojeBrasil();
  const [rodadas, parametros] = await Promise.all([rodadasDoTipo("FEEDBACK", hoje), obterParametros()]);
  const comParticipantes = await Promise.all(
    rodadas.map(async (r) => ({ rodada: r, ...(await participantesDoFeedback(r, hoje)) })),
  );

  // Residente: rodadas abertas de que participa.
  const paraResponder: ItemParaResponder[] = responde
    ? comParticipantes
        .filter(({ rodada, residentes }) => !rodada.finalizada && residentes.some((r) => r.id === usuario.id))
        .map(({ rodada, staff, progresso }) => ({
          rodada,
          faltam: progresso.faltamPorRespondente.get(usuario.id) ?? 0,
          total: staff.length,
          href: `/desempenho/feedback/${rodada.id}`,
        }))
    : [];

  // Ano escolhido (o atual e os cinco seguintes) e, no resultado de cada um, ativos ou arquivados.
  const filtros = await searchParams;
  const anoAtual = quadrimestreDaData(hoje).anoInicio;
  const anos = anosOferecidos(hoje);
  const ano = escolherAno(filtros.ano, anos, anoAtual);
  const arquivados = filtros.arquivados === "1";

  // Staff: o próprio resultado nas rodadas finalizadas do ano (nunca mostra quem respondeu).
  const meusResultados = recebe
    ? (
        await Promise.all(
          filtrarRodadas(rodadas, { ano, arquivados })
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
  const quantidadeArquivadas = filtrarRodadas(rodadas, { ano, arquivados: true }).length;

  const cartoes: RodadaComProgresso[] = comParticipantes.map(({ rodada, progresso }) => ({
    ...rodada,
    feitas: progresso.feitas,
    esperadas: progresso.esperadas,
  }));

  return (
    <>
      <CabecalhoPagina
        titulo="Feedback"
        descricao={
          responde
            ? "Avalie cada preceptor e coordenador no quadrimestre. Suas respostas são anônimas para o preceptor."
            : "Feedback anônimo dos residentes sobre o staff, por quadrimestre. Cada pessoa vê o próprio resultado quando a rodada é finalizada."
        }
      />

      <div className="flex flex-col gap-8">
        {responde && <ParaVoceResponder itens={paraResponder} alvo="pessoas do staff" hoje={hoje} />}

        {recebe && (
          <div className="flex flex-col gap-4">
            <SeletorAnoResultados
              base="/desempenho/feedback"
              anos={anos}
              ano={ano}
              arquivados={arquivados}
              quantidadeArquivadas={quantidadeArquivadas}
            />

            {coordenacao && !arquivados && (
              <>
                <AbertasEmOutrosAnos tipo="FEEDBACK" rodadas={rodadas} ano={ano} base="/desempenho/feedback" />
                <CartoesQuadrimestres tipo="FEEDBACK" ano={ano} rodadas={cartoes} base="/desempenho/feedback" hoje={hoje} />
              </>
            )}

            <section aria-labelledby="meu-resultado" className="rounded-2xl border border-line bg-surface p-6 shadow-card">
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
                <div className="mt-4 grid gap-6 lg:grid-cols-2">
                  {meusResultados.map(({ rodada, resultado }) => (
                    <div key={rodada.id} className="rounded-xl border border-line p-4">
                      <h3 className="mb-3 text-sm font-semibold text-petrol-text">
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
          </div>
        )}
      </div>
    </>
  );
}
