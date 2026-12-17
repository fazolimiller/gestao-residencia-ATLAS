import type { Metadata } from "next";
import { ChevronDown } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { hojeBrasil, SEMANA_CURTA } from "@/lib/datas";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { agruparFeriados, origemFeriado } from "@/lib/escala/feriados";
import { diaIso } from "@/lib/escala/servico";
import { LinhaServico } from "./linha-servico";
import { PainelServico } from "./painel-servico";
import { BotaoExcluirFeriado, ImportarNacionais, NovoFeriado } from "./feriados-ui";
import { Segmentado } from "@/components/ui/segmentado";

export const metadata: Metadata = { title: "Serviços e feriados" };

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const SEMANA = SEMANA_CURTA;
const INICIAIS = ["D", "S", "T", "Q", "Q", "S", "S"];

export default async function Cadastros({ searchParams }: PageProps<"/escalas/cadastros">) {
  await exigirPermissao("cadastros.gerenciar");

  const filtros = await searchParams;
  const hoje = hojeBrasil();
  const anoAtual = Number(hoje.slice(0, 4));
  const pedido = typeof filtros.ano === "string" ? Number(filtros.ano) : anoAtual;
  const ano = Number.isInteger(pedido) && pedido >= 2020 && pedido <= 2100 ? pedido : anoAtual;
  const aba = filtros.aba === "feriados" ? "feriados" : "servicos";
  const inicioAno = new Date(Date.UTC(ano, 0, 1));
  const fimAno = new Date(Date.UTC(ano, 11, 31));

  const [servicos, feriados, periodos, totalResidentes, comEstagio, comPlantao, comDiaria] = await Promise.all([
    db.site.findMany({ orderBy: [{ kind: "asc" }, { name: "asc" }] }),
    db.holiday.findMany({ where: { date: { gte: inicioAno, lte: fimAno } }, orderBy: { date: "asc" } }),
    db.rotation.findMany({
      where: { type: "STAGE", siteId: { not: null }, startDate: { lte: fimAno }, endDate: { gte: inicioAno } },
      select: { siteId: true, residentId: true },
    }),
    db.residentProfile.count({ where: { user: { active: true, role: "RESIDENT" } } }),
    db.rotation.groupBy({ by: ["siteId"], where: { siteId: { not: null } } }),
    db.shift.groupBy({ by: ["siteId"], where: { siteId: { not: null } } }),
    db.dailyAssignment.groupBy({ by: ["siteId"] }),
  ]);

  const usoPorServico = new Map<string, Set<string>>();
  for (const p of periodos) {
    if (!p.siteId) continue;
    if (!usoPorServico.has(p.siteId)) usoPorServico.set(p.siteId, new Set());
    usoPorServico.get(p.siteId)!.add(p.residentId);
  }
  const usados = new Set([...comEstagio, ...comPlantao, ...comDiaria].map((x) => x.siteId).filter(Boolean));
  const ativos = servicos.filter((s) => s.active);
  const inativos = servicos.filter((s) => !s.active);

  const linha = (s: (typeof servicos)[number]) => (
    <LinhaServico
      key={s.id}
      servico={{ id: s.id, nome: s.name, tipo: s.kind, usos: s.uses, cobertura: s.dailyCoverage, cor: s.color, rotina: s.inRoutine, ativo: s.active }}
      uso={s.uses.includes("ROTATION") ? (usoPorServico.get(s.id)?.size ?? 0) : null}
      totalResidentes={totalResidentes}
      usado={usados.has(s.id)}
      ano={ano}
    />
  );

  const feriadosLista = feriados.map((f) => ({ id: f.id, dia: diaIso(f.date), nome: f.name, origem: origemFeriado(diaIso(f.date)) }));
  const porDia = new Map(feriadosLista.map((f) => [f.dia, f]));
  const locais = feriadosLista.filter((f) => f.origem === "LOCAL").length;
  const gruposFeriados = agruparFeriados(feriadosLista);
  const href = (a: string, y = ano) => `/escalas/cadastros?aba=${a}${y !== anoAtual ? `&ano=${y}` : ""}`;

  return (
    <>
      <CabecalhoPagina
        titulo="Serviços e feriados"
        descricao="Locais de estágio e de escala diária, e o calendário de feriados usado nas escalas e nas regras de folga."
        acoes={
          <Segmentado
            rotulo="Seção"
            opcoes={[
              { id: "servicos", rotulo: "Serviços", n: ativos.length },
              { id: "feriados", rotulo: "Feriados", n: feriados.length },
            ].map((o) => ({
              chave: o.id,
              href: href(o.id),
              ativo: aba === o.id,
              rotulo: (
                <>
                  {o.rotulo} <span className="ml-0.5 text-xs font-semibold text-ink-muted">{o.n}</span>
                </>
              ),
            }))}
          />
        }
      />

      {aba === "servicos" ? (
        <section aria-label="Serviços">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] text-ink-muted">Uso em {ano}: residentes com estágio no serviço no ano.</p>
            <PainelServico />
          </div>
          <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[56rem] border-collapse text-left text-[13px]">
                <caption className="sr-only">Serviços cadastrados</caption>
                <thead className="bg-bg/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <tr>
                    {["Serviço", "Tipo", "Usado em", "Mínimo por dia", `Uso em ${ano}`, "Situação"].map((h) => (
                      <th key={h} scope="col" className="border-b border-line px-4 py-2.5 font-semibold">
                        {h}
                      </th>
                    ))}
                    <th scope="col" className="border-b border-line px-4 py-2.5">
                      <span className="sr-only">Ações</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ativos.map(linha)}
                  {ativos.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-5 text-ink-muted">Nenhum serviço ativo. Cadastre o primeiro em “Novo serviço”.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {inativos.length > 0 && (
              <details className="group border-t border-line">
                <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-[13px] font-semibold text-ink-secondary hover:bg-bg/60 [&::-webkit-details-marker]:hidden">
                  <ChevronDown size={16} className="-rotate-90 transition-transform group-open:rotate-0" aria-hidden="true" />
                  Inativos ({inativos.length})
                </summary>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[56rem] border-collapse text-left text-[13px]">
                    <caption className="sr-only">Serviços inativos</caption>
                    <tbody>{inativos.map(linha)}</tbody>
                  </table>
                </div>
              </details>
            )}
          </div>
        </section>
      ) : (
        <section aria-label="Feriados">
          <Segmentado
            rotulo="Escolher o ano"
            className="mb-4"
            opcoes={[ano - 1, ano, ano + 1].map((a) => ({ chave: String(a), href: href("feriados", a), rotulo: a, ativo: a === ano }))}
          />

          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
            <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
              <div className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-3 lg:grid-cols-4" aria-hidden="true">
                {MESES.map((m, mes) => {
                  const primeiro = new Date(Date.UTC(ano, mes, 1)).getUTCDay();
                  const ultimo = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
                  return (
                    <div key={m}>
                      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-ink-secondary">{m}</p>
                      <div className="grid grid-cols-7 gap-0.5 text-center text-[10.5px] tabular-nums">
                        {INICIAIS.map((s, i) => (
                          <span key={i} className="text-[9.5px] font-semibold text-ink-muted/80">{s}</span>
                        ))}
                        {Array.from({ length: primeiro }, (_, i) => <span key={`v${i}`} />)}
                        {Array.from({ length: ultimo }, (_, i) => {
                          const d = `${ano}-${String(mes + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
                          const f = porDia.get(d);
                          const sem = (primeiro + i) % 7;
                          return (
                            <span
                              key={d}
                              title={f?.nome}
                              className={`grid h-5 place-items-center rounded ${
                                f
                                  ? f.origem === "NACIONAL"
                                    ? "bg-danger font-bold text-white"
                                    : "bg-gold font-bold text-navy"
                                  : sem === 0 || sem === 6
                                    ? "text-ink-muted/70"
                                    : "text-ink-secondary"
                              } ${d === hoje ? "ring-[1.5px] ring-inset ring-petrol font-bold" : ""}`}
                            >
                              {i + 1}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
              <ul aria-label="Legenda" className="flex flex-wrap gap-x-4 gap-y-1 px-5 pb-4 text-xs text-ink-secondary">
                <li className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-danger" aria-hidden="true" />Feriado nacional</li>
                <li className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-gold" aria-hidden="true" />Feriado local (estadual ou municipal)</li>
                <li className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded ring-[1.5px] ring-inset ring-petrol" aria-hidden="true" />Hoje</li>
              </ul>
            </div>

            <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
              <div className="flex items-baseline justify-between gap-2 border-b border-line px-4 py-3.5">
                <h2 className="text-base font-semibold tracking-tight text-navy">Feriados de {ano}</h2>
                <span className="text-xs text-ink-muted">
                  {feriados.length} · {locais} loca{locais === 1 ? "l" : "is"}
                </span>
              </div>
              <NovoFeriado />
              {feriadosLista.length === 0 ? (
                <p className="px-4 py-5 text-sm text-ink-muted">Nenhum feriado cadastrado em {ano}. Importe os nacionais abaixo.</p>
              ) : (
                <ul>
                  {gruposFeriados.map((f) => {
                    const sem = new Date(`${f.inicio}T00:00:00Z`).getUTCDay();
                    const periodo = f.ids.length > 1;
                    return (
                      <li key={f.ids[0]} className="grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-3 border-b border-line px-4 py-2.5 last:border-0">
                        <span>
                          <span className="block text-[15px] font-semibold leading-tight tabular-nums text-navy">
                            {f.inicio.slice(8)}/{f.inicio.slice(5, 7)}
                          </span>
                          <span className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                            {SEMANA[sem]}
                          </span>
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-semibold text-navy">{f.nome}</span>
                          <span className="mt-0.5 flex flex-wrap gap-1">
                            <span
                              className={`rounded px-1.5 text-[10.5px] font-semibold ${
                                f.origem === "NACIONAL" ? "bg-danger/10 text-danger" : "bg-gold/20 text-navy"
                              }`}
                            >
                              {f.origem === "NACIONAL" ? "Nacional" : "Local"}
                            </span>
                            {periodo && (
                              <span className="rounded bg-bg px-1.5 text-[10.5px] font-semibold text-navy ring-1 ring-inset ring-line">
                                até {f.fim.slice(8)}/{f.fim.slice(5, 7)} · {f.ids.length} dias
                              </span>
                            )}
                            {!periodo && (sem === 0 || sem === 6) && (
                              <span className="rounded bg-bg px-1.5 text-[10.5px] font-semibold text-ink-muted ring-1 ring-inset ring-line">
                                fim de semana
                              </span>
                            )}
                          </span>
                        </span>
                        <BotaoExcluirFeriado ids={f.ids} nome={f.nome} />
                      </li>
                    );
                  })}
                </ul>
              )}
              <ImportarNacionais ano={ano} />
            </div>
          </div>
        </section>
      )}
    </>
  );
}
