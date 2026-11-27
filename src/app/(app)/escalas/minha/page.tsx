import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarPlus, FileDown } from "lucide-react";
import { exigirUsuario } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { hojeBrasil } from "@/lib/datas";
import { CabecalhoPagina, Cartao } from "@/components/ui/cabecalho-pagina";
import { NavegadorMes } from "@/components/escala/navegador-mes";
import { dataCurta, nomeDoMes } from "@/lib/escala/descricao";
import { normalizarMes } from "@/lib/escala/servico";
import { diaDaSemanaNumero, somarDias } from "@/lib/escala/regras";
import {
  montarCalendario,
  progressoPeriodo,
  resumirMes,
  type DiaMinha,
  type EventoMinha,
  type TipoPeriodo,
} from "@/lib/escala/minha";
import { carregarMinhaEscala, carregarPeriodos, proximasFolgas, type FolgaLista } from "@/lib/escala/minha-servidor";

export const metadata: Metadata = { title: "Minha escala" };

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const ddmm = (iso: string) => dataCurta(iso).slice(0, 5);

const COR_EVENTO: Record<EventoMinha["tipo"], string> = {
  diaria: "bg-active text-petrol-text",
  diurno: "bg-[#2e4a66] text-white",
  noturno: "bg-navy text-white",
  folga: "bg-success/10 text-success",
};
const COR_PERIODO: Record<TipoPeriodo, string> = {
  INTERNAL: "bg-petrol/55",
  EXTERNAL: "bg-navy",
  FERIAS: "bg-gold",
};
const ROTULO_PERIODO: Record<TipoPeriodo, string> = { INTERNAL: "Interno", EXTERNAL: "Externo", FERIAS: "Férias" };

/**
 * Minha escala (residente): o mês em calendário (ou em lista, e sempre em lista no celular),
 * o estágio atual com o progresso, o resumo do mês e as folgas. Só o que já foi publicado.
 */
export default async function MinhaEscala({ searchParams }: PageProps<"/escalas/minha">) {
  const usuario = await exigirUsuario();
  const perfil = await db.residentProfile.findUnique({
    where: { userId: usuario.id },
    select: { year: true },
  });

  if (!perfil) {
    return (
      <>
        <CabecalhoPagina titulo="Minha escala" descricao="Seus plantões, estágios e folgas." />
        <Cartao titulo="Somente para residentes">
          Esta tela mostra a escala pessoal de residentes. Use a Escala do mês e o Quadro de rodízio para ver a escala geral.
        </Cartao>
      </>
    );
  }

  const p = await searchParams;
  const hoje = hojeBrasil();
  const mes = normalizarMes(p.mes);
  const emLista = p.ver === "lista";
  const [entrada, folgas, periodosAdiante] = await Promise.all([
    carregarMinhaEscala(usuario.id, mes, hoje),
    proximasFolgas(usuario.id, hoje),
    carregarPeriodos(usuario.id, hoje, somarDias(hoje, 400)),
  ]);
  const semanas = montarCalendario(entrada);
  const resumo = resumirMes(entrada);
  const atual = periodosAdiante.find((x) => x.inicio <= hoje && x.fim >= hoje);
  const proximos = periodosAdiante.filter((x) => x.inicio > hoje).slice(0, 3);
  const href = (m: string, ver = emLista ? "lista" : "") => `/escalas/minha?mes=${m}${ver ? `&ver=${ver}` : ""}`;

  return (
    <>
      <CabecalhoPagina
        titulo="Minha escala"
        descricao={`${usuario.nome} · ${perfil.year} · mostra só o que já foi publicado.`}
        acoes={
          <>
            <a
              href={`/escalas/minha/pdf?mes=${mes}`}
              download
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium text-navy hover:border-ink-muted/40"
            >
              <FileDown size={16} aria-hidden="true" />
              Exportar PDF do mês
            </a>
            <Link
              href="/escalas/folgas"
              className="inline-flex items-center gap-2 rounded-lg bg-navy px-3.5 py-2 text-sm font-semibold text-white hover:bg-navy/90"
            >
              <CalendarPlus size={16} aria-hidden="true" />
              Pedir folga
            </Link>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <NavegadorMes mes={mes} montarHref={(m) => href(m)} />
        <nav aria-label="Formato" className="hidden rounded-xl bg-line/70 p-1 text-[13px] md:inline-flex">
          {[
            { ver: "", rotulo: "Calendário" },
            { ver: "lista", rotulo: "Lista" },
          ].map((o) => {
            const ativo = (o.ver === "lista") === emLista;
            return (
              <Link
                key={o.rotulo}
                href={href(mes, o.ver)}
                aria-current={ativo ? "page" : undefined}
                className={`rounded-lg px-3 py-1.5 font-medium ${ativo ? "bg-surface text-navy shadow-sm" : "text-ink-secondary hover:text-navy"}`}
              >
                {o.rotulo}
              </Link>
            );
          })}
        </nav>
        <ul aria-label="Legenda" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-secondary lg:ml-auto">
          {[
            ["Escala diária", COR_EVENTO.diaria],
            ["Diurno", COR_EVENTO.diurno],
            ["Noturno", COR_EVENTO.noturno],
            ["Folga", COR_EVENTO.folga],
          ].map(([r, c]) => (
            <li key={r} className="inline-flex items-center gap-1.5">
              <span className={`h-3 w-3 rounded ring-1 ring-inset ring-navy/15 ${c}`} aria-hidden="true" />
              {r}
            </li>
          ))}
        </ul>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-label={`Escala de ${nomeDoMes(mes)}`} className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          {!emLista && <Calendario semanas={semanas} />}
          <Agenda semanas={semanas} sempre={emLista} />
        </section>

        <aside className="flex flex-col gap-6">
          <section className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
            <div className="flex items-baseline justify-between gap-2 px-5 pt-4">
              <h2 className="text-sm font-semibold text-navy">Estágio atual</h2>
              <Link href="/escalas/rodizio" className="inline-flex items-center gap-1 text-[13px] font-medium text-petrol-text hover:underline">
                Quadro de rodízio <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
            <div className="px-5 pb-5 pt-3">
              {atual ? (
                <EstagioAtual periodo={atual} hoje={hoje} />
              ) : (
                <p className="text-sm text-ink-secondary">Sem estágio ou férias hoje.</p>
              )}
            </div>
            {proximos.length > 0 && (
              <ul className="border-t border-line text-[13px]">
                {proximos.map((x) => (
                  <li key={x.id} className="grid grid-cols-[10px_minmax(0,1fr)_auto] items-center gap-2.5 border-b border-line px-5 py-2.5 last:border-0">
                    <span className={`h-2.5 w-2.5 rounded-sm ${COR_PERIODO[x.tipo]}`} aria-hidden="true" />
                    <span className="truncate text-navy">
                      {x.rotulo}
                      {x.tipo === "EXTERNAL" && <span className="text-xs text-ink-muted"> · externo</span>}
                    </span>
                    <span className="text-xs tabular-nums text-ink-muted">
                      {ddmm(x.inicio)} a {ddmm(x.fim)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
            <h2 className="px-5 pb-3 pt-4 text-sm font-semibold text-navy first-letter:uppercase">Resumo de {nomeDoMes(mes).split(" ")[0]}</h2>
            <dl className="grid grid-cols-2 border-t border-line">
              {[
                [resumo.noturnos, `noturno${resumo.noturnos === 1 ? "" : "s"} (${resumo.horasNoturno}h)`],
                [resumo.diurnos, `diurno${resumo.diurnos === 1 ? "" : "s"} (${resumo.horasDiurno}h)`],
                [resumo.diasEscalaDiaria, "dias de escala diária"],
                [resumo.diasFolga, `folga${resumo.diasFolga === 1 ? "" : "s"}`],
              ].map(([n, r], i) => (
                <div key={i} className={`px-5 py-3 ${i % 2 === 0 ? "border-r border-line" : ""} ${i < 2 ? "border-b border-line" : ""}`}>
                  <dd className="text-2xl font-semibold tabular-nums tracking-tight text-navy">{n}</dd>
                  <dt className="text-xs text-ink-muted">{r}</dt>
                </div>
              ))}
            </dl>
          </section>

          <section className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
            <div className="flex items-baseline justify-between gap-2 px-5 pb-3 pt-4">
              <h2 className="text-sm font-semibold text-navy">Próximas folgas</h2>
              <Link href="/escalas/folgas" className="inline-flex items-center gap-1 text-[13px] font-medium text-petrol-text hover:underline">
                Ver pedidos <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
            {folgas.length === 0 ? (
              <p className="border-t border-line px-5 py-4 text-sm text-ink-secondary">Nenhuma folga marcada.</p>
            ) : (
              <ul className="border-t border-line">
                {folgas.map((f) => <LinhaFolga key={f.id} f={f} />)}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </>
  );
}

function Evento({ e, compacto = false }: { e: EventoMinha; compacto?: boolean }) {
  return (
    <span
      className={`flex min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium ${COR_EVENTO[e.tipo]} ${compacto ? "" : "w-fit"}`}
      title={e.detalhe ? `${e.rotulo} ${e.detalhe}` : e.rotulo}
    >
      <span className="truncate">{e.rotulo}</span>
      {e.detalhe && !compacto && <span className="shrink-0 text-[10.5px] font-normal opacity-90">{e.detalhe}</span>}
    </span>
  );
}

function Calendario({ semanas }: { semanas: DiaMinha[][] }) {
  return (
    <div className="hidden md:block">
      <div className="grid grid-cols-7 border-b border-line" aria-hidden="true">
        {SEMANA.map((s) => (
          <div key={s} className="px-2.5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            {s}
          </div>
        ))}
      </div>
      <ol className="grid grid-cols-7">
        {semanas.flat().map((d) => (
          <li
            key={d.dia}
            aria-label={`${dataCurta(d.dia)}${d.feriado ? `, ${d.feriado}` : ""}${d.eventos.length ? `: ${d.eventos.map((e) => `${e.rotulo}${e.detalhe ? ` ${e.detalhe}` : ""}`).join(", ")}` : ""}`}
            className={`relative flex min-h-28 min-w-0 flex-col gap-1 border-b border-r border-line px-1.5 pb-2 pt-1.5 [&:nth-child(7n)]:border-r-0 ${
              d.foraDoMes ? "bg-bg/60" : d.naoUtil ? "bg-bg/40" : ""
            }`}
          >
            {d.periodo && (
              <span
                className={`absolute inset-x-0 top-0 h-1 ${COR_PERIODO[d.periodo.tipo]} ${d.foraDoMes ? "opacity-40" : ""}`}
                title={d.periodo.rotulo}
                aria-hidden="true"
              />
            )}
            <div className="mt-0.5 flex items-center justify-between gap-1">
              <span
                className={`grid h-6 w-6 place-items-center rounded-md text-[13px] font-semibold tabular-nums ${
                  d.hoje ? "bg-petrol text-white" : d.foraDoMes ? "text-ink-muted/70" : "text-navy"
                }`}
              >
                {Number(d.dia.slice(8))}
              </span>
              {d.feriado && !d.foraDoMes && <span className="truncate text-[10px] font-semibold text-danger">{d.feriado}</span>}
            </div>
            {!d.foraDoMes && (
              <>
                {d.periodo?.comeca && (
                  <span className="truncate px-0.5 text-[10.5px] font-semibold text-ink-secondary">▸ {d.periodo.rotulo}</span>
                )}
                {d.eventos.map((e, i) => <Evento key={i} e={e} compacto />)}
                {d.eventos.length === 0 && !d.naoUtil && d.periodo?.tipo !== "FERIAS" && d.periodo?.tipo !== "EXTERNAL" && (
                  <span className="px-0.5 text-[11px] text-ink-muted">Rotina 7h–19h</span>
                )}
              </>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** O mês como agenda, semana a semana. No celular aparece sempre; no computador, só no modo Lista. */
function Agenda({ semanas, sempre }: { semanas: DiaMinha[][]; sempre: boolean }) {
  return (
    <div className={sempre ? "" : "md:hidden"}>
      {semanas.map((semana) => {
        const doMes = semana.filter((d) => !d.foraDoMes);
        if (doMes.length === 0) return null;
        return (
          <section key={semana[0].dia} aria-label={`Semana de ${ddmm(doMes[0].dia)} a ${ddmm(doMes.at(-1)!.dia)}`}>
            <h3 className="border-b border-line bg-bg px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
              Semana de {ddmm(doMes[0].dia)} a {ddmm(doMes.at(-1)!.dia)}
            </h3>
            <ul>
              {doMes.map((d) => (
                <li
                  key={d.dia}
                  className={`grid grid-cols-[3.25rem_minmax(0,1fr)] gap-3 border-b border-line px-4 py-2.5 ${d.naoUtil ? "bg-bg/40" : ""} ${
                    d.hoje ? "shadow-[inset_3px_0_0_var(--atlas-petrol)]" : ""
                  }`}
                >
                  <div>
                    <span className="sr-only">{dataCurta(d.dia)} </span>
                    <span aria-hidden="true" className="block text-lg font-semibold leading-tight tabular-nums tracking-tight text-navy">{d.dia.slice(8)}</span>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{d.hoje ? "hoje" : SEMANA[diaDaSemanaNumero(d.dia)]}</span>
                  </div>
                  <div className="flex min-h-7 flex-wrap items-center gap-1.5">
                    {d.periodo?.comeca && (
                      <span className="text-[11px] font-semibold text-ink-secondary">Estágio: {d.periodo.rotulo}</span>
                    )}
                    {d.eventos.map((e, i) => <Evento key={i} e={e} />)}
                    {d.feriado && <span className="text-xs font-semibold text-danger">{d.feriado}</span>}
                    {d.eventos.length === 0 && !d.feriado && (
                      <span className="text-xs text-ink-muted">
                        {d.naoUtil ? "Livre" : d.periodo?.tipo === "FERIAS" ? "Férias" : d.periodo?.tipo === "EXTERNAL" ? "Estágio externo" : "Rotina 7h–19h"}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function EstagioAtual({ periodo, hoje }: { periodo: { rotulo: string; tipo: TipoPeriodo; inicio: string; fim: string }; hoje: string }) {
  const pr = progressoPeriodo(periodo, hoje);
  return (
    <>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{ROTULO_PERIODO[periodo.tipo]}</p>
      <p className="mt-1 text-xl font-semibold tracking-tight text-navy">{periodo.rotulo}</p>
      <p className="text-[13px] text-ink-secondary">
        {dataCurta(periodo.inicio)} a {dataCurta(periodo.fim)}
      </p>
      <div
        role="progressbar"
        aria-label={`Dia ${pr.dia} de ${pr.total}`}
        aria-valuemin={0}
        aria-valuemax={pr.total}
        aria-valuenow={pr.dia}
        className="mt-3.5 h-2 overflow-hidden rounded-full bg-active"
      >
        <div className="h-full rounded-full bg-petrol" style={{ width: `${pr.fracao * 100}%` }} />
      </div>
      <p className="mt-1.5 flex justify-between text-xs tabular-nums text-ink-muted">
        <span>Dia {pr.dia} de {pr.total}</span>
        <span>{pr.faltam === 0 ? "termina hoje" : `falta${pr.faltam === 1 ? "" : "m"} ${pr.faltam} dia${pr.faltam === 1 ? "" : "s"}`}</span>
      </p>
    </>
  );
}

function LinhaFolga({ f }: { f: FolgaLista }) {
  const quando = `${SEMANA[diaDaSemanaNumero(f.inicio)]} ${ddmm(f.inicio)}${f.fim !== f.inicio ? ` a ${ddmm(f.fim)}` : ""}`;
  return (
    <li className="flex items-center justify-between gap-3 border-b border-line px-5 py-3 last:border-0">
      <div className="min-w-0">
        <p className="text-[13px] font-semibold text-navy first-letter:uppercase">{quando}</p>
        <p className="truncate text-xs text-ink-muted">{f.origem}</p>
      </div>
      {f.situacao === "EM_ANALISE" ? (
        <span className="shrink-0 rounded-md bg-warning/10 px-2 py-0.5 text-[11px] font-semibold text-warning">Em análise</span>
      ) : f.situacao === "PLANEJADA" && !f.emTroca ? (
        <Link href={`/escalas/folgas?troca=${f.id}`} className="shrink-0 text-xs font-medium text-petrol-text hover:underline">
          Pedir troca
        </Link>
      ) : (
        <span className="shrink-0 rounded-md bg-success/10 px-2 py-0.5 text-[11px] font-semibold text-success">
          {f.emTroca ? "Troca pedida" : f.situacao === "PLANEJADA" ? "Planejada" : "Aprovada"}
        </span>
      )}
    </li>
  );
}
