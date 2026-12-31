import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, PenLine, Search } from "lucide-react";
import { exigirUsuario } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { anoDaCasa } from "@/lib/virada-ano";
import { hojeBrasil } from "@/lib/datas";
import { lancamentosDaTurma, lancamentosDoResidente, obterParametros } from "@/lib/desempenho/consultas";
import {
  ANOS_RESIDENTE,
  DIMENSOES,
  ROTULO_ATENCAO,
  ROTULO_DIMENSAO,
  atencaoDoResidente,
  montarHistorico,
  type AbaHistorico,
  type AnoResidente,
  type Atencao,
} from "@/lib/desempenho/notas";
import { quadrimestreDaData, rotuloAnoResidencia } from "@/lib/desempenho/regras";
import { podeFazer } from "@/lib/rbac/permissoes";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { EtiquetaAno } from "@/components/escala/etiqueta-ano";
import { HistoricoNotas, Nota } from "@/components/desempenho/historico";
import { AvaliacoesRecebidas } from "@/components/desempenho/avaliacao-recebida";
import { avaliacoesRecebidas } from "@/lib/desempenho/rodadas-consultas";
import { CartoesDimensao, GraficoResidencia, MiniLinha } from "@/components/desempenho/evolucao";

export const metadata: Metadata = { title: "Histórico" };

const COR_ATENCAO: Record<Atencao, string> = {
  ABAIXO_DO_MINIMO: "bg-danger/10 text-danger",
  NOTA_FALTANDO: "bg-warning/10 text-warning",
  EM_DIA: "bg-success/10 text-success",
};

function lerAba(valor: unknown): AnoResidente | null {
  return ANOS_RESIDENTE.find((a) => a === valor) ?? null;
}

/** Aba inicial: a do ano mais recente com notas; sem notas, a do ano atual do residente. */
function abaInicial(abas: AbaHistorico[], anoAtual: AnoResidente): AnoResidente {
  const comNotas = abas.filter((a) => a.anoResidencia !== null);
  return comNotas.length ? comNotas[comNotas.length - 1].anoResidente : anoAtual;
}

/** Histórico de um residente: cartões das dimensões, gráfico da residência e a tabela por quadrimestre. */
function DetalheResidente({
  abas,
  aba,
  hrefAba,
  notaMinima,
}: {
  abas: AbaHistorico[];
  aba: AnoResidente;
  hrefAba: (a: AnoResidente) => string;
  notaMinima: number;
}) {
  const ativa = abas.find((a) => a.anoResidente === aba) ?? abas[0];
  return (
    <div className="flex flex-col gap-6">
      <CartoesDimensao aba={ativa} notaMinima={notaMinima} />
      <GraficoResidencia abas={abas} notaMinima={notaMinima} />
      <HistoricoNotas abas={abas} abaAtiva={aba} hrefAba={hrefAba} notaMinima={notaMinima} />
    </div>
  );
}

export default async function Historico({ searchParams }: PageProps<"/desempenho/historico">) {
  const usuario = await exigirUsuario();
  const coordenacao = podeFazer(usuario.perfil, "desempenho.gerenciar");
  if (!coordenacao && !podeFazer(usuario.perfil, "desempenho.historico_proprio")) redirect("/?acesso=negado");

  const filtros = await searchParams;
  const parametros = await obterParametros();

  // Residente: sempre o próprio histórico (o parâmetro "residente" da URL é ignorado).
  if (!coordenacao) {
    const perfil = await db.residentProfile.findUnique({ where: { userId: usuario.id }, select: { year: true } });
    if (!perfil) redirect("/?acesso=negado");
    const [lancamentos, recebidas] = await Promise.all([
      lancamentosDoResidente(usuario.id),
      avaliacoesRecebidas(usuario.id, hojeBrasil()),
    ]);
    const abas = montarHistorico(lancamentos);
    const aba = lerAba(filtros.aba) ?? abaInicial(abas, anoDaCasa(perfil.year) ?? "R1");
    return (
      <>
        <CabecalhoPagina
          titulo="Histórico"
          descricao="Suas notas em cada quadrimestre nas três dimensões avaliadas (Teórica, Prática e Ético-profissional) e a média anual de cada uma."
        />
        <DetalheResidente abas={abas} aba={aba} hrefAba={(a) => `/desempenho/historico?aba=${a}`} notaMinima={parametros.notaMinima} />
        <div className="mt-6">
          <AvaliacoesRecebidas itens={recebidas} lancamentos={lancamentos} notaMinima={parametros.notaMinima} />
        </div>
      </>
    );
  }

  // Externos (ano "E") não têm Histórico.
  const residentes = await db.residentProfile.findMany({
    where: { year: { not: "E" }, user: { role: { not: "PLACEHOLDER" } } },
    select: { userId: true, year: true, user: { select: { name: true, active: true } } },
  });
  const escolhido = residentes.find((r) => r.userId === filtros.residente);
  const botaoLancar = (
    <Link
      href="/desempenho/historico/lancar"
      className="inline-flex items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-card hover:bg-navy/90"
    >
      <PenLine size={16} aria-hidden="true" />
      Lançar notas
    </Link>
  );

  // Coordenação com um residente escolhido.
  if (escolhido) {
    const abas = montarHistorico(await lancamentosDoResidente(escolhido.userId));
    const aba = lerAba(filtros.aba) ?? abaInicial(abas, anoDaCasa(escolhido.year) ?? "R1");
    return (
      <>
        <CabecalhoPagina titulo="Histórico" acoes={botaoLancar} />
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2.5 text-xl font-semibold tracking-tight text-navy">
            <EtiquetaAno ano={escolhido.year} />
            {escolhido.user.name}
            <span className="text-sm font-normal text-ink-secondary">· hoje {escolhido.year}{escolhido.user.active ? "" : " · inativo"}</span>
          </h2>
          <Link href="/desempenho/historico" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-petrol-text hover:underline">
            <ArrowLeft size={14} aria-hidden="true" />
            Visão da turma
          </Link>
        </div>
        <DetalheResidente
          abas={abas}
          aba={aba}
          hrefAba={(a) => `/desempenho/historico?residente=${escolhido.userId}&aba=${a}`}
          notaMinima={parametros.notaMinima}
        />
      </>
    );
  }

  // Coordenação: visão da turma no ano da residência atual.
  const hoje = hojeBrasil();
  const { anoInicio, numero } = quadrimestreDaData(hoje);
  const turma = await lancamentosDaTurma(anoInicio);
  const busca = typeof filtros.q === "string" ? filtros.q.trim().slice(0, 60) : "";
  const soAtencao = filtros.f === "atencao";
  const linhas = residentes
    .filter((r) => r.user.active)
    .map((r) => {
      const aba = montarHistorico(turma.get(r.userId) ?? []).find((a) => a.anoResidente === r.year)!;
      return { r, aba, atencao: atencaoDoResidente(aba, numero, parametros.notaMinima) };
    });
  const precisam = linhas.filter((l) => l.atencao !== "EM_DIA").length;
  const visiveis = linhas.filter(
    (l) =>
      (!soAtencao || l.atencao !== "EM_DIA") &&
      (!busca || l.r.user.name.toLocaleLowerCase("pt-BR").includes(busca.toLocaleLowerCase("pt-BR"))),
  );
  const inativos = residentes.filter((r) => !r.user.active).sort((a, b) => a.user.name.localeCompare(b.user.name, "pt-BR"));
  const href = (f?: string) => `/desempenho/historico${f || busca ? `?${new URLSearchParams({ ...(f ? { f } : {}), ...(busca ? { q: busca } : {}) })}` : ""}`;

  return (
    <>
      <CabecalhoPagina
        titulo="Histórico"
        descricao="Notas dos residentes por quadrimestre nas três dimensões. O residente vê as próprias notas assim que são lançadas."
        acoes={botaoLancar}
      />

      <section aria-labelledby="t-turma" className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <h2 id="t-turma" className="text-base font-semibold tracking-tight text-navy">
            Ano da residência {rotuloAnoResidencia(anoInicio)}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <form action="/desempenho/historico" role="search" className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3">
              {soAtencao && <input type="hidden" name="f" value="atencao" />}
              <Search size={15} className="text-ink-muted" aria-hidden="true" />
              <label htmlFor="busca-residente" className="sr-only">Buscar residente</label>
              <input
                id="busca-residente"
                name="q"
                type="search"
                defaultValue={busca}
                placeholder="Buscar residente"
                className="w-44 bg-transparent py-1.5 text-sm text-ink outline-none placeholder:text-ink-muted"
              />
            </form>
            {[
              { f: undefined, r: "Todos", n: linhas.length },
              { f: "atencao", r: "Precisa de atenção", n: precisam },
            ].map((o) => {
              const ativo = (o.f === "atencao") === soAtencao;
              return (
                <Link
                  key={o.r}
                  href={href(o.f)}
                  aria-current={ativo ? "true" : undefined}
                  className={`inline-flex min-h-9 items-center rounded-full border px-3.5 text-sm font-medium ${
                    ativo ? "border-petrol bg-active font-semibold text-petrol-text" : "border-line bg-surface text-ink-secondary hover:bg-bg"
                  }`}
                >
                  {o.r} ({o.n})
                </Link>
              );
            })}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[46rem] border-collapse text-left text-[13px]">
            <caption className="sr-only">Médias do ano de cada residente nas três dimensões</caption>
            <thead className="bg-bg/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              <tr>
                <th scope="col" className="border-y border-line px-5 py-2.5 font-semibold">Residente</th>
                {DIMENSOES.map((d) => (
                  <th key={d} scope="col" className="border-y border-line px-4 py-2.5 text-right font-semibold">
                    {ROTULO_DIMENSAO[d]}
                  </th>
                ))}
                <th scope="col" className="border-y border-line px-4 py-2.5 font-semibold">Quadrimestres</th>
                <th scope="col" className="border-y border-line px-5 py-2.5 font-semibold">Atenção</th>
              </tr>
            </thead>
            {(["R3", "R2", "R1"] as const).map((ano) => {
              const doAno = visiveis.filter((l) => l.r.year === ano).sort((a, b) => a.r.user.name.localeCompare(b.r.user.name, "pt-BR"));
              if (doAno.length === 0) return null;
              return (
                <tbody key={ano}>
                  <tr>
                    <th colSpan={6} scope="colgroup" className="border-b border-line bg-bg px-5 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                      {ano} · {doAno.length} residente{doAno.length === 1 ? "" : "s"}
                    </th>
                  </tr>
                  {doAno.map(({ r, aba, atencao }) => (
                    <tr key={r.userId} className="hover:bg-bg/40 [&>td]:border-b [&>td]:border-line">
                      <td className="px-5 py-2.5">
                        <Link href={`/desempenho/historico?residente=${r.userId}`} className="inline-flex items-center gap-2 font-medium text-navy hover:underline">
                          <EtiquetaAno ano={r.year} />
                          {r.user.name}
                        </Link>
                      </td>
                      {DIMENSOES.map((d) => (
                        <td key={d} className="px-4 py-2.5 text-right">
                          <Nota valor={aba.medias[d].media} minima={parametros.notaMinima} forte />
                        </td>
                      ))}
                      <td className="px-4 py-2.5">
                        <MiniLinha aba={aba} notaMinima={parametros.notaMinima} />
                      </td>
                      <td className="px-5 py-2.5">
                        <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${COR_ATENCAO[atencao]}`}>
                          {ROTULO_ATENCAO[atencao]}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              );
            })}
          </table>
          {visiveis.length === 0 && <p className="px-5 py-6 text-sm text-ink-muted">Nenhum residente com esse filtro.</p>}
        </div>
        <p className="border-t border-line px-5 py-3 text-xs text-ink-muted">
          Médias parciais do ano (quadrimestres lançados até agora). A minilinha mostra a média das dimensões em cada quadrimestre.
        </p>
      </section>

      {inativos.length > 0 && (
        <details className="mt-4 rounded-2xl border border-line bg-surface px-5 py-3 shadow-card">
          <summary className="cursor-pointer text-[13px] font-semibold text-ink-secondary">Residentes inativos ({inativos.length})</summary>
          <ul className="mt-2 flex flex-wrap gap-2">
            {inativos.map((r) => (
              <li key={r.userId}>
                <Link href={`/desempenho/historico?residente=${r.userId}`} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1 text-[13px] text-ink-secondary hover:border-petrol">
                  <EtiquetaAno ano={r.year} />
                  {r.user.name}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
