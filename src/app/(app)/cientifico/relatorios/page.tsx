import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { EtiquetaAno } from "@/components/escala/etiqueta-ano";
import { montarRelatorio, type LinhaResidente } from "@/lib/cientifico/relatorio";
import { ROTULO_FASE, ROTULO_SITUACAO_RESIDENTE, type Fase, type SituacaoResidente } from "@/lib/cientifico/regras";
import { hojeDia } from "@/lib/datas";

export const metadata: Metadata = { title: "Relatórios do Científico" };

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const FASES: Fase[] = ["PROJETO", "EXECUCAO", "PUBLICACAO", "ENCERRADO"];
const COR_FASE: Record<Fase, string> = {
  PROJETO: "bg-petrol/45 text-navy",
  EXECUCAO: "bg-petrol text-white",
  PUBLICACAO: "bg-navy text-white",
  ENCERRADO: "bg-ink-muted/35 text-navy",
};
const COR_SITUACAO: Record<SituacaoResidente, string> = {
  ATRASADO: "bg-danger/10 text-danger",
  PRAZO_PERTO: "bg-warning/10 text-warning",
  EM_DIA: "bg-success/10 text-success",
  CONCLUIDO: "bg-bg text-ink-muted ring-1 ring-inset ring-line",
  SEM_TRABALHO: "bg-danger/10 text-danger",
};

function Cartao({ titulo, nota, children }: { titulo: string; nota?: string; children: React.ReactNode }) {
  const id = `rel-${titulo.normalize("NFD").replace(/[^\w]+/g, "-").toLowerCase()}`;
  return (
    <section aria-labelledby={id} className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pb-2 pt-4">
        <h2 id={id} className="text-base font-semibold tracking-tight text-navy">{titulo}</h2>
        {nota && <span className="text-xs text-ink-muted">{nota}</span>}
      </div>
      {children}
    </section>
  );
}

function Barras({ linhas }: { linhas: { rotulo: string; valor: number; parteVermelha?: number; apagado?: boolean }[] }) {
  const max = Math.max(1, ...linhas.map((l) => l.valor));
  return (
    <ul className="flex flex-col gap-2.5">
      {linhas.map((l) => (
        <li key={l.rotulo} className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_2rem] items-center gap-3 text-[13px]">
          <span className={`truncate ${l.apagado ? "text-ink-muted" : "text-ink"}`} title={l.rotulo}>{l.rotulo}</span>
          <span className="flex h-3 overflow-hidden rounded-full bg-bg" aria-hidden="true">
            <span className="h-full bg-navy" style={{ width: `${((l.valor - (l.parteVermelha ?? 0)) / max) * 100}%` }} />
            {!!l.parteVermelha && <span className="h-full bg-danger" style={{ width: `${(l.parteVermelha / max) * 100}%` }} />}
          </span>
          <span className={`text-right font-semibold tabular-nums ${l.apagado ? "text-ink-muted" : "text-navy"}`}>
            {l.valor}
            {!!l.parteVermelha && <span className="sr-only"> ({l.parteVermelha} com pendência)</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Situacao({ r }: { r: LinhaResidente }) {
  const rotulo =
    r.situacao === "PRAZO_PERTO" && r.diasProximo !== null
      ? r.diasProximo === 0
        ? "Prazo hoje"
        : `Prazo em ${r.diasProximo} dia${r.diasProximo === 1 ? "" : "s"}`
      : ROTULO_SITUACAO_RESIDENTE[r.situacao];
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${COR_SITUACAO[r.situacao]}`}>{rotulo}</span>;
}

export default async function Relatorios({ searchParams }: PageProps<"/cientifico/relatorios">) {
  await exigirPermissao("cientifico.relatorios");
  const p = await searchParams;
  const hoje = hojeDia();
  const atual = hoje.getUTCFullYear();
  const pedido = typeof p.ano === "string" ? Number(p.ano) : atual;
  const ano = Number.isInteger(pedido) && pedido >= 2020 && pedido <= 2100 ? pedido : atual;
  const r = await montarRelatorio(ano, hoje);
  const totalFases = FASES.reduce((s, f) => s + r.porFase[f], 0);
  const maxMes = Math.max(1, ...r.producoesPorMes);
  const grupos = (["R3", "R2", "R1"] as const).map((a) => ({ ano: a, lista: r.residentes.filter((x) => x.ano === a) })).filter((g) => g.lista.length);

  return (
    <>
      <CabecalhoPagina
        titulo="Relatórios do Científico"
        descricao="Visão da COREME sobre os trabalhos da residência."
        acoes={
          <>
            <nav aria-label="Escolher o ano" className="inline-flex rounded-xl bg-line/70 p-1 text-[13px]">
              {[ano - 1, ano, ano + 1].map((a) => (
                <Link
                  key={a}
                  href={`/cientifico/relatorios?ano=${a}`}
                  aria-current={a === ano ? "true" : undefined}
                  className={`rounded-lg px-3.5 py-1.5 font-medium ${a === ano ? "bg-surface text-navy shadow-sm" : "text-ink-secondary hover:text-navy"}`}
                >
                  {a}
                </Link>
              ))}
            </nav>
            <a
              href={`/cientifico/relatorios/pdf?ano=${ano}`}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-navy px-4 text-sm font-semibold text-white shadow-card hover:bg-navy/90"
            >
              <Download size={16} aria-hidden="true" />
              Exportar PDF
            </a>
          </>
        }
      />

      <dl className="mb-6 grid grid-cols-2 overflow-hidden rounded-2xl border border-line bg-surface shadow-card lg:grid-cols-5">
        {[
          { r: "trabalhos ativos", n: r.resumo.ativos, alerta: false },
          { r: "com pendência de prazo", n: r.resumo.atrasados, alerta: r.resumo.atrasados > 0 },
          { r: "residentes sem trabalho", n: r.resumo.semTrabalho, alerta: r.resumo.semTrabalho > 0 },
          { r: "encerrados", n: r.resumo.encerrados, alerta: false },
          { r: `produções em ${ano}`, n: r.resumo.producoes, alerta: false },
        ].map((x) => (
          <div key={x.r} className="flex flex-col-reverse border-b border-r border-line px-5 py-3.5 lg:border-b-0 lg:last:border-r-0">
            <dt className="text-xs text-ink-muted">{x.r}</dt>
            <dd className={`text-2xl font-semibold tabular-nums tracking-tight ${x.alerta ? "text-danger" : "text-navy"}`}>{x.n}</dd>
          </div>
        ))}
      </dl>

      <div className="mb-6 grid gap-6 xl:grid-cols-2">
        <Cartao titulo="Trabalhos por fase" nota={`${totalFases} no total`}>
          <div className="px-5 pb-5">
            {totalFases === 0 ? (
              <p className="text-sm text-ink-muted">Nenhum trabalho cadastrado.</p>
            ) : (
              <>
                <div
                  role="img"
                  aria-label={FASES.map((f) => `${ROTULO_FASE[f]}: ${r.porFase[f]}`).join(", ")}
                  className="flex h-9 gap-0.5 overflow-hidden rounded-lg"
                >
                  {FASES.filter((f) => r.porFase[f] > 0).map((f) => (
                    <span key={f} className={`grid place-items-center text-xs font-bold tabular-nums ${COR_FASE[f]}`} style={{ flex: r.porFase[f] }}>
                      {r.porFase[f]}
                    </span>
                  ))}
                </div>
                <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-secondary" aria-hidden="true">
                  {FASES.map((f) => (
                    <li key={f} className="inline-flex items-center gap-1.5">
                      <span className={`h-2.5 w-2.5 rounded-sm ${COR_FASE[f].split(" ")[0]}`} />
                      {ROTULO_FASE[f]}
                    </li>
                  ))}
                </ul>
                <h3 className="mb-2.5 mt-5 text-[13px] font-semibold text-navy">Por tipo de estudo</h3>
                <Barras linhas={r.porTipo.map((t) => ({ rotulo: t.tipo, valor: t.quantidade }))} />
              </>
            )}
          </div>
        </Cartao>

        <Cartao titulo="Carga por orientador" nota="trabalhos ativos">
          <div className="px-5 pb-5">
            {r.porOrientador.length === 0 ? (
              <p className="text-sm text-ink-muted">Nenhum trabalho ativo.</p>
            ) : (
              <>
                <Barras
                  linhas={r.porOrientador.map((o) => ({
                    rotulo: o.nome,
                    valor: o.ativos,
                    parteVermelha: o.atrasados,
                    apagado: o.nome === "Sem orientador",
                  }))}
                />
                <ul className="mt-3 flex gap-4 text-xs text-ink-secondary" aria-hidden="true">
                  <li className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-navy" />Em dia</li>
                  <li className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-danger" />Com pendência de prazo</li>
                </ul>
                <details className="mt-4 text-[13px]">
                  <summary className="cursor-pointer font-medium text-petrol-text">Ver os trabalhos de cada orientador</summary>
                  <ul className="mt-2 flex flex-col gap-2">
                    {r.porOrientador.map((o) => (
                      <li key={o.nome}>
                        <span className="font-semibold text-navy">{o.nome}</span>
                        <ul className="list-disc pl-5 text-xs text-ink-muted">
                          {o.trabalhos.map((t) => <li key={t}>{t}</li>)}
                        </ul>
                      </li>
                    ))}
                  </ul>
                </details>
              </>
            )}
          </div>
        </Cartao>
      </div>

      <div className="mb-6">
        <Cartao titulo="Residentes" nota="trabalhos em que cada residente participa">
          {grupos.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-ink-muted">Nenhum residente ativo.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[40rem] border-collapse text-left text-[13px]">
                <caption className="sr-only">Situação dos residentes nos trabalhos científicos</caption>
                <thead className="bg-bg/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <tr>
                    {["Residente", "Trabalhos ativos", "Como participa", "Situação"].map((h) => (
                      <th key={h} scope="col" className="border-y border-line px-5 py-2.5 font-semibold">{h}</th>
                    ))}
                  </tr>
                </thead>
                {grupos.map((g) => (
                  <tbody key={g.ano}>
                    <tr>
                      <th colSpan={4} scope="colgroup" className="border-b border-line bg-bg px-5 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                        {g.ano} · {g.lista.length} residente{g.lista.length === 1 ? "" : "s"}
                      </th>
                    </tr>
                    {g.lista.map((x) => (
                      <tr key={x.nome} className="[&>td]:border-b [&>td]:border-line">
                        <td className="px-5 py-2.5">
                          <span className="flex items-center gap-2 font-medium text-navy">
                            <EtiquetaAno ano={x.ano} />
                            {x.nome}
                          </span>
                        </td>
                        <td className="px-5 py-2.5 tabular-nums">{x.ativos}</td>
                        <td className="px-5 py-2.5 text-ink-secondary">{x.papeis.length ? x.papeis.join(", ") : "—"}</td>
                        <td className="px-5 py-2.5"><Situacao r={x} /></td>
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
          )}
        </Cartao>
      </div>

      <Cartao titulo={`Produção científica em ${ano}`} nota={`${r.resumo.producoes} produç${r.resumo.producoes === 1 ? "ão" : "ões"}`}>
        <div className="px-5 pb-4 pt-2">
          <div role="img" aria-label={`Produções por mês em ${ano}: ${r.producoesPorMes.map((n, i) => `${MESES[i]} ${n}`).join(", ")}`} className="grid h-28 grid-cols-12 items-end gap-1.5">
            {r.producoesPorMes.map((n, i) => (
              <div key={i} className="flex h-full flex-col items-center justify-end gap-1">
                {n > 0 && <span className="text-[11px] font-semibold tabular-nums text-navy">{n}</span>}
                <span className={`block w-full max-w-7 rounded-t ${n > 0 ? "bg-petrol" : "h-0.5 bg-line"}`} style={n > 0 ? { height: `${(n / maxMes) * 72}px` } : undefined} />
                <span className="text-[10.5px] uppercase text-ink-muted">{MESES[i]}</span>
              </div>
            ))}
          </div>
        </div>
        {r.producoes.length === 0 ? (
          <p className="border-t border-line px-5 py-4 text-sm text-ink-muted">Nenhuma produção registrada no período.</p>
        ) : (
          <div className="overflow-x-auto border-t border-line">
            <table className="w-full min-w-[44rem] border-collapse text-left text-[13px]">
              <caption className="sr-only">Produções científicas do ano</caption>
              <thead className="bg-bg/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  {["Tipo", "Título", "Evento ou periódico", "Situação", "Data", "Responsável"].map((h) => (
                    <th key={h} scope="col" className="border-b border-line px-5 py-2.5 font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.producoes.map((x, i) => (
                  <tr key={i} className="[&>td]:border-b [&>td]:border-line [&:last-child>td]:border-0">
                    <td className="px-5 py-2.5">
                      <span className="rounded-md bg-bg px-2 py-0.5 text-[11.5px] font-semibold text-ink-secondary ring-1 ring-inset ring-line">{x.tipo}</span>
                    </td>
                    <td className="px-5 py-2.5 font-medium text-navy">{x.titulo}</td>
                    <td className="px-5 py-2.5 text-ink-secondary">{x.local}</td>
                    <td className="px-5 py-2.5">{x.situacao}</td>
                    <td className="whitespace-nowrap px-5 py-2.5 tabular-nums">{x.data}</td>
                    <td className="px-5 py-2.5">{x.responsavel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Cartao>
    </>
  );
}
