import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { hojeBrasil, isoParaBr } from "@/lib/datas";
import {
  ANOS_ANTERIORES_LANCAMENTO,
  obterParametros,
  residentesDoQuadrimestre,
} from "@/lib/desempenho/consultas";
import { chaveQuadrimestre, lerChaveQuadrimestre, quadrimestresLancaveis } from "@/lib/desempenho/notas";
import {
  periodoDoQuadrimestre,
  quadrimestreDaData,
  rotuloAnoResidencia,
  rotuloQuadrimestre,
} from "@/lib/desempenho/regras";
import { salvarNotasDoQuadrimestre } from "@/server/desempenho-acoes";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { FormularioNotas } from "./formulario-notas";

export const metadata: Metadata = { title: "Lançar notas" };

export default async function LancarNotas({ searchParams }: PageProps<"/desempenho/historico/lancar">) {
  await exigirPermissao("desempenho.gerenciar");

  const hoje = hojeBrasil();
  const atual = quadrimestreDaData(hoje);
  const opcoes = quadrimestresLancaveis(hoje, ANOS_ANTERIORES_LANCAMENTO);
  const filtros = await searchParams;
  const pedido = typeof filtros.q === "string" ? lerChaveQuadrimestre(filtros.q) : null;
  const escolhido =
    opcoes.find((o) => o.anoResidencia === pedido?.anoResidencia && o.numero === pedido?.numero) ?? opcoes[0];

  const [residentes, parametros] = await Promise.all([
    residentesDoQuadrimestre(escolhido.anoResidencia, escolhido.numero, hoje),
    obterParametros(),
  ]);
  const periodo = periodoDoQuadrimestre(escolhido.anoResidencia, escolhido.numero);
  const anterior = escolhido.anoResidencia < atual.anoInicio;
  const chave = chaveQuadrimestre(escolhido.anoResidencia, escolhido.numero);

  return (
    <>
      <Link
        href="/desempenho/historico"
        className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-secondary hover:text-navy"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Histórico
      </Link>
      <CabecalhoPagina
        titulo="Lançar notas"
        descricao="Notas de 0 a 10 de todos os residentes no quadrimestre. Campo vazio significa nota ainda não lançada. O residente vê as notas assim que você salva."
      />

      <form method="get" className="mb-6 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="q" className="block text-sm font-medium text-navy">
            Quadrimestre
          </label>
          <select
            id="q"
            name="q"
            defaultValue={chave}
            className="mt-1.5 block rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink"
          >
            {opcoes.map((o) => {
              const c = chaveQuadrimestre(o.anoResidencia, o.numero);
              const ehAtual = o.anoResidencia === atual.anoInicio && o.numero === atual.numero;
              return (
                <option key={c} value={c}>
                  {rotuloQuadrimestre(o.numero)} · {rotuloAnoResidencia(o.anoResidencia)}
                  {ehAtual ? " (atual)" : ""}
                </option>
              );
            })}
          </select>
        </div>
        <button
          type="submit"
          className="rounded-xl border border-navy px-4 py-2.5 text-sm font-medium text-navy hover:bg-bg"
        >
          Abrir
        </button>
      </form>

      <section className="rounded-2xl border border-line bg-surface p-6 shadow-card">
        <h2 className="text-base font-semibold tracking-tight text-navy">
          {rotuloQuadrimestre(escolhido.numero)} · {rotuloAnoResidencia(escolhido.anoResidencia)}
        </h2>
        <p className="text-xs text-ink-muted">
          {isoParaBr(periodo.inicio)} a {isoParaBr(periodo.fim)}
        </p>
        {anterior && (
          <p className="mt-3 rounded-lg border border-line bg-bg px-3 py-2 text-xs text-ink-secondary">
            Ano anterior: aparecem os residentes de hoje com o ano que tinham naquele ano da residência
            (ex.: quem hoje é ME3 aparece como ME2 em {rotuloAnoResidencia(atual.anoInicio - 1)}).
          </p>
        )}
        <FormularioNotas
          key={chave}
          acao={salvarNotasDoQuadrimestre.bind(null, escolhido.anoResidencia, escolhido.numero)}
          residentes={residentes}
          notaMinima={parametros.notaMinima}
        />
      </section>
    </>
  );
}
