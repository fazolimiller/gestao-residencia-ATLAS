import type { Metadata } from "next";
import { exigirPermissao } from "@/lib/auth/sessao";
import { hojeBrasil } from "@/lib/datas";
import { participantesDaAvaliacao, rodadasDoTipo } from "@/lib/desempenho/rodadas-consultas";
import { escolherAno } from "@/lib/desempenho/rodadas";
import { anosOferecidos, quadrimestreDaData } from "@/lib/desempenho/regras";
import { podeFazer } from "@/lib/rbac/permissoes";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { SeletorAnoResultados } from "@/components/desempenho/seletor-ano";
import {
  AbertasEmOutrosAnos,
  CartoesQuadrimestres,
  ParaVoceResponder,
  type ItemParaResponder,
  type RodadaComProgresso,
} from "@/components/desempenho/cartoes-rodada";

export const metadata: Metadata = { title: "Avaliação" };

export default async function Avaliacao({ searchParams }: PageProps<"/desempenho/avaliacao">) {
  const usuario = await exigirPermissao("desempenho.avaliar");
  const coordenacao = podeFazer(usuario.perfil, "desempenho.gerenciar");
  const hoje = hojeBrasil();
  const rodadas = await rodadasDoTipo("EVALUATION", hoje);

  // Progresso de cada rodada: o meu (para "Para você responder") e o geral (cartões da coordenação).
  const comParticipantes = await Promise.all(
    rodadas.map(async (r) => ({ rodada: r, ...(await participantesDaAvaliacao(r, hoje)) })),
  );

  const paraResponder: ItemParaResponder[] = comParticipantes
    .filter(({ rodada }) => !rodada.finalizada)
    .map(({ rodada, residentes, progresso }) => ({
      rodada,
      faltam: progresso.faltamPorRespondente.get(usuario.id) ?? 0,
      total: residentes.filter((r) => r.id !== usuario.id).length,
      href: `/desempenho/avaliacao/${rodada.id}`,
    }));

  const filtros = await searchParams;
  const anoAtual = quadrimestreDaData(hoje).anoInicio;
  const anos = anosOferecidos(hoje);
  const ano = escolherAno(filtros.ano, anos, anoAtual);
  const cartoes: RodadaComProgresso[] = comParticipantes.map(({ rodada, progresso }) => ({
    ...rodada,
    feitas: progresso.feitas,
    esperadas: progresso.esperadas,
  }));

  return (
    <>
      <CabecalhoPagina
        titulo="Avaliação"
        descricao="Preceptores e coordenação avaliam cada residente no quadrimestre. As avaliações geram a nota Ético-profissional. Cada um vê só as avaliações que fez."
      />

      <div className="flex flex-col gap-8">
        <ParaVoceResponder itens={paraResponder} alvo="residentes" />

        {coordenacao && (
          <div className="flex flex-col gap-4">
            <SeletorAnoResultados
              base="/desempenho/avaliacao"
              anos={anos}
              ano={ano}
              arquivados={false}
              quantidadeArquivadas={0}
            />
            <AbertasEmOutrosAnos tipo="EVALUATION" rodadas={rodadas} ano={ano} base="/desempenho/avaliacao" />
            <CartoesQuadrimestres tipo="EVALUATION" ano={ano} rodadas={cartoes} base="/desempenho/avaliacao" />
          </div>
        )}
      </div>
    </>
  );
}
