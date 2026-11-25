import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { montarRelatorio } from "@/lib/cientifico/relatorio";
import { hojeDia } from "@/lib/datas";

export const metadata: Metadata = { title: "Relatórios do Científico" };

function Bloco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-6 shadow-card">
      <h2 className="mb-3 text-base font-semibold tracking-tight text-navy">{titulo}</h2>
      <div className="text-sm leading-relaxed text-ink-secondary">{children}</div>
    </section>
  );
}

export default async function Relatorios({ searchParams }: PageProps<"/cientifico/relatorios">) {
  await exigirPermissao("cientifico.relatorios");
  const p = await searchParams;
  const hoje = hojeDia();
  const atual = hoje.getUTCFullYear();
  const pedido = typeof p.ano === "string" ? Number(p.ano) : atual;
  const ano = Number.isInteger(pedido) && pedido >= 2020 && pedido <= 2100 ? pedido : atual;
  const r = await montarRelatorio(ano, hoje);

  return (
    <>
      <CabecalhoPagina
        titulo="Relatórios do Científico"
        descricao="Visão da COREME: trabalhos ativos, pendências por residente e orientador, e a produção científica do ano."
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Escolher o ano" className="flex gap-2 text-sm">
          {[ano - 1, ano, ano + 1].map((a) => (
            <Link
              key={a}
              href={`/cientifico/relatorios?ano=${a}`}
              aria-current={a === ano ? "true" : undefined}
              className={`inline-flex min-h-9 items-center rounded-full border px-3.5 font-medium ${
                a === ano ? "border-petrol bg-active font-semibold text-petrol-text" : "border-line bg-surface text-ink-secondary hover:bg-bg"
              }`}
            >
              {a}
            </Link>
          ))}
        </nav>
        <a
          href={`/cientifico/relatorios/pdf?ano=${ano}`}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-navy px-4 text-sm font-semibold text-white shadow-card hover:bg-navy/90 hover:shadow-realce"
        >
          <Download size={16} aria-hidden="true" />
          Exportar PDF
        </a>
      </div>

      <dl className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Trabalhos ativos", r.resumo.ativos],
          ["Com pendência de prazo", r.resumo.atrasados],
          ["Encerrados", r.resumo.encerrados],
          [`Produções em ${ano}`, r.resumo.producoes],
        ].map(([rotulo, valor]) => (
          <div key={String(rotulo)} className="rounded-2xl border border-line bg-surface p-5 shadow-card">
            <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{rotulo}</dt>
            <dd className="mt-1 text-3xl font-semibold tracking-tight text-navy">{valor}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 xl:grid-cols-2">
        <Bloco titulo="Trabalhos ativos por orientador">
          {r.porOrientador.length === 0 ? (
            <p>Nenhum trabalho ativo.</p>
          ) : (
            <ul className="divide-y divide-line">
              {r.porOrientador.map((o) => (
                <li key={o.nome} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-navy">{o.nome}</span>
                    <span className="text-xs text-ink-muted">
                      {o.ativos} ativo{o.ativos === 1 ? "" : "s"}
                      {o.atrasados > 0 && <span className="font-semibold text-danger"> · {o.atrasados} com pendência</span>}
                    </span>
                  </div>
                  <ul className="mt-1 list-disc pl-5 text-xs text-ink-muted">
                    {o.trabalhos.map((t) => <li key={t}>{t}</li>)}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </Bloco>

        <Bloco titulo="Pendências por residente">
          {r.pendencias.length === 0 ? (
            <p>Nenhuma pendência de prazo.</p>
          ) : (
            <ul className="divide-y divide-line">
              {r.pendencias.map((x) => (
                <li key={x.residente} className="py-3">
                  <span className="font-medium text-navy">{x.residente}</span> <span className="text-xs text-ink-muted">({x.ano})</span>
                  <ul className="mt-1 list-disc pl-5 text-xs text-danger">
                    {x.itens.map((i) => <li key={i}>{i}</li>)}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </Bloco>

        <div className="xl:col-span-2">
          <Bloco titulo={`Produção científica em ${ano}`}>
            {r.producoes.length === 0 ? (
              <p>Nenhuma produção registrada no período.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="text-xs uppercase tracking-wide text-ink-muted">
                      <th className="py-2 pr-3 font-semibold">Tipo</th>
                      <th className="py-2 pr-3 font-semibold">Título</th>
                      <th className="py-2 pr-3 font-semibold">Evento ou periódico</th>
                      <th className="py-2 pr-3 font-semibold">Situação</th>
                      <th className="py-2 pr-3 font-semibold">Data</th>
                      <th className="py-2 font-semibold">Responsável</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {r.producoes.map((x, i) => (
                      <tr key={i}>
                        <td className="py-2 pr-3">{x.tipo}</td>
                        <td className="py-2 pr-3 font-medium text-navy">{x.titulo}</td>
                        <td className="py-2 pr-3">{x.local}</td>
                        <td className="py-2 pr-3">{x.situacao}</td>
                        <td className="py-2 pr-3">{x.data}</td>
                        <td className="py-2">{x.responsavel}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Bloco>
        </div>
      </div>
    </>
  );
}
