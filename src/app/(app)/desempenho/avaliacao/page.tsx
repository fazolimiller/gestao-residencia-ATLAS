import type { Metadata } from "next";
import { exigirPermissao } from "@/lib/auth/sessao";
import { hojeBrasil } from "@/lib/datas";
import { participantesDaAvaliacao, respostasAguardandoJulgamento, rodadasDoTipo } from "@/lib/desempenho/rodadas-consultas";
import { escolherAno } from "@/lib/desempenho/rodadas";
import { anosOferecidos, quadrimestreDaData } from "@/lib/desempenho/regras";
import { podeFazer } from "@/lib/rbac/permissoes";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { SeletorAnoResultados } from "@/components/desempenho/seletor-ano";
import {
  AbertasEmOutrosAnos,
  CartoesPeriodos,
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
    rodadas.map(async (r) => ({
      rodada: r,
      ...(await participantesDaAvaliacao(r, hoje)),
      // Avaliações de preceptores que ainda aguardam a coordenação aprovar ou invalidar.
      aguardando: coordenacao && !r.arquivadaEm ? await respostasAguardandoJulgamento(r.id) : undefined,
    })),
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
  // Na Avaliação, a coordenação vê quem ainda não terminou (no Feedback, anônimo, nunca).
  const cartoes: RodadaComProgresso[] = comParticipantes.map(({ rodada, progresso, avaliadores, aguardando }) => ({
    ...rodada,
    aguardando,
    feitas: progresso.feitas,
    esperadas: progresso.esperadas,
    pendentes: avaliadores
      .map((a) => ({ nome: a.nome, faltam: progresso.faltamPorRespondente.get(a.id) ?? 0, voce: a.id === usuario.id }))
      .filter((a) => a.faltam > 0)
      .sort((a, b) => b.faltam - a.faltam || a.nome.localeCompare(b.nome, "pt-BR")),
  }));

  return (
    <>
      <CabecalhoPagina
        titulo="Avaliação"
        descricao="Preceptores e coordenação avaliam cada residente no quadrimestre. As avaliações dos preceptores passam pela aprovação da coordenação antes de entrar na nota Ético-profissional. Cada um vê só as avaliações que fez."
      />

      <div className="flex flex-col gap-8">
        <ParaVoceResponder itens={paraResponder} alvo="residentes" hoje={hoje} />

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
            <CartoesPeriodos tipo="EVALUATION" ano={ano} rodadas={cartoes} base="/desempenho/avaliacao" hoje={hoje} />
          </div>
        )}
      </div>
    </>
  );
}
