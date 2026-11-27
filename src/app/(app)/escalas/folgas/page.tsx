import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck, TriangleAlert } from "lucide-react";
import { exigirUsuario } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";
import { db } from "@/lib/db";
import { formatarDiaCalendario, hojeBrasil, hojeDia } from "@/lib/datas";
import { CabecalhoPagina, Cartao } from "@/components/ui/cabecalho-pagina";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { EtiquetaAno } from "@/components/escala/etiqueta-ano";
import { dataCurta, nomeDoMes } from "@/lib/escala/descricao";
import { diaIso, limitesDoMes, mesVizinho, paraDate } from "@/lib/escala/servico";
import { diaDaSemanaNumero } from "@/lib/escala/regras";
import { ROTULO_STATUS } from "@/lib/folgas";
import { avisosAoAprovar, diasDoPeriodo } from "@/lib/folgas-impacto";
import { cancelarPedido } from "@/server/folgas-acoes";
import { FormularioPedido } from "./formulario-pedido";
import { DecidirPedido } from "./decidir-pedido";

export const metadata: Metadata = { title: "Folgas" };

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const POR_PAGINA = 20;

function periodo(ini: Date, fim: Date) {
  return ini.getTime() === fim.getTime()
    ? formatarDiaCalendario(ini)
    : `${formatarDiaCalendario(ini)} a ${formatarDiaCalendario(fim)}`;
}

/** "Sex 04/12" ou "10/12 a 11/12". */
function periodoCurto(ini: string, fim: string) {
  return ini === fim
    ? `${SEMANA[diaDaSemanaNumero(ini)]} ${dataCurta(ini).slice(0, 5)}`
    : `${dataCurta(ini).slice(0, 5)} a ${dataCurta(fim).slice(0, 5)}`;
}

const COR_STATUS = {
  PENDING: "bg-warning/10 text-warning",
  APPROVED: "bg-success/10 text-success",
  REJECTED: "bg-danger/10 text-danger",
  CANCELLED: "bg-bg text-ink-muted ring-1 ring-inset ring-line",
} as const;

function Selo({ status, rotulo }: { status: keyof typeof ROTULO_STATUS; rotulo?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${COR_STATUS[status]}`}>
      {rotulo ?? ROTULO_STATUS[status]}
    </span>
  );
}

const fmtDataHora = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default async function Folgas({ searchParams }: PageProps<"/escalas/folgas">) {
  const usuario = await exigirUsuario();
  const p = await searchParams;
  const texto = (v: unknown) => (typeof v === "string" ? v : undefined);

  if (podeFazer(usuario.perfil, "folga.decidir")) {
    return (
      <VisaoCoordenacao
        mes={texto(p.mes)}
        residente={texto(p.residente)}
        decisao={texto(p.decisao)}
        quantos={Number(texto(p.quantos)) || POR_PAGINA}
      />
    );
  }
  if (podeFazer(usuario.perfil, "folga.pedir")) {
    return <VisaoResidente usuarioId={usuario.id} hoje={hojeDia()} troca={texto(p.troca)} />;
  }

  return (
    <>
      <CabecalhoPagina titulo="Folgas" descricao="Pedidos de folga dos residentes." />
      <Cartao titulo="Sem ações para o seu perfil">
        Residentes pedem folga e a coordenação decide. Para ver quem está de folga em cada dia, abra a Escala do mês.
      </Cartao>
    </>
  );
}

/* -------------------------------- Residente -------------------------------- */

async function VisaoResidente({ usuarioId, hoje, troca }: { usuarioId: string; hoje: Date; troca?: string }) {
  const [pedidos, planejadas] = await Promise.all([
    db.leaveRequest.findMany({
      where: { residentId: usuarioId, origin: "REQUESTED" },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        startDate: true,
        endDate: true,
        status: true,
        leaveType: true,
        justification: true,
        decisionNote: true,
        replacesId: true,
        createdAt: true,
      },
    }),
    // Folgas planejadas só podem ser trocadas depois que o plantão de origem for publicado.
    db.leaveRequest.findMany({
      where: {
        residentId: usuarioId,
        origin: "PLANNED",
        status: "APPROVED",
        startDate: { gte: hoje },
        shiftAssignment: { status: "PUBLISHED" },
      },
      orderBy: { startDate: "asc" },
      select: { id: true, startDate: true },
    }),
  ]);

  const emTroca = new Set(pedidos.filter((x) => x.status === "PENDING" && x.replacesId).map((x) => x.replacesId!));

  return (
    <>
      <CabecalhoPagina
        titulo="Folgas"
        descricao="Peça uma folga ou a troca de uma folga planejada. A coordenação decide e você é avisado. Suas folgas aparecem na Minha escala."
      />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Cartao titulo="Novo pedido">
          <FormularioPedido
            trocaInicial={troca}
            planejadas={planejadas
              .filter((x) => !emTroca.has(x.id))
              .map((x) => ({ id: x.id, rotulo: formatarDiaCalendario(x.startDate) }))}
          />
        </Cartao>

        <section className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          <h2 className="px-6 pb-3 pt-5 text-base font-semibold tracking-tight text-navy">Meus pedidos</h2>
          {pedidos.length === 0 ? (
            <p className="border-t border-line px-6 py-4 text-sm text-ink-secondary">Você ainda não fez pedidos.</p>
          ) : (
            <ul className="border-t border-line">
              {pedidos.map((x) => (
                <li key={x.id} className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-6 py-3.5 last:border-0">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-navy">{periodo(x.startDate, x.endDate)}</p>
                    <p className="text-xs text-ink-muted">
                      {x.leaveType} · pedido em {fmtDataHora.format(x.createdAt).slice(0, 5)}
                    </p>
                    {x.justification && <p className="mt-1 text-xs text-ink-secondary">Motivo: {x.justification}</p>}
                    {x.decisionNote && <p className="mt-1 text-xs text-ink-secondary">Observação da coordenação: {x.decisionNote}</p>}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <Selo status={x.status} />
                    {x.status === "PENDING" && (
                      <BotaoAcao
                        acao={cancelarPedido.bind(null, x.id)}
                        rotulo="Cancelar pedido"
                        variante="discreto"
                        perigo
                        tituloConfirmacao="Cancelar o pedido?"
                        confirmacao="O pedido deixa de aguardar decisão. Você poderá fazer outro depois."
                      />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

/* ------------------------------- Coordenação ------------------------------- */

async function VisaoCoordenacao({
  mes,
  residente,
  decisao,
  quantos,
}: {
  mes?: string;
  residente?: string;
  decisao?: string;
  quantos: number;
}) {
  const hoje = hojeBrasil();
  const mesAtual = hoje.slice(0, 7);
  const filtroMes = mes && /^\d{4}-\d{2}$/.test(mes) ? mes : "todos";
  const filtroDecisao = decisao === "APPROVED" || decisao === "REJECTED" ? decisao : undefined;
  const limite = Math.min(Math.max(quantos, POR_PAGINA), 500);
  const { inicio: iniAtual } = limitesDoMes(mesAtual);
  const noMesAtual = { gte: paraDate(iniAtual), lt: paraDate(`${mesVizinho(mesAtual, 1)}-01`) };

  const intervaloFiltro =
    filtroMes === "todos" ? undefined : { inicio: paraDate(limitesDoMes(filtroMes).inicio), fim: paraDate(limitesDoMes(filtroMes).fim) };

  const [pendentes, registro, totalRegistro, aprovadosMes, recusadosMes, residentes] = await Promise.all([
    db.leaveRequest.findMany({
      where: { origin: "REQUESTED", status: "PENDING" },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        residentId: true,
        startDate: true,
        endDate: true,
        leaveType: true,
        justification: true,
        replacesId: true,
        createdAt: true,
        resident: { select: { year: true, user: { select: { name: true } } } },
      },
    }),
    db.leaveRequest.findMany({
      where: {
        origin: "REQUESTED",
        status: filtroDecisao ? filtroDecisao : { in: ["APPROVED", "REJECTED", "CANCELLED"] },
        ...(residente ? { residentId: residente } : {}),
        ...(intervaloFiltro ? { startDate: { lte: intervaloFiltro.fim }, endDate: { gte: intervaloFiltro.inicio } } : {}),
      },
      orderBy: [{ decidedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      take: limite,
      select: {
        id: true,
        startDate: true,
        endDate: true,
        status: true,
        leaveType: true,
        justification: true,
        decisionNote: true,
        decidedById: true,
        decidedAt: true,
        replacesId: true,
        resident: { select: { year: true, user: { select: { name: true } } } },
      },
    }),
    db.leaveRequest.count({
      where: {
        origin: "REQUESTED",
        status: filtroDecisao ? filtroDecisao : { in: ["APPROVED", "REJECTED", "CANCELLED"] },
        ...(residente ? { residentId: residente } : {}),
        ...(intervaloFiltro ? { startDate: { lte: intervaloFiltro.fim }, endDate: { gte: intervaloFiltro.inicio } } : {}),
      },
    }),
    db.leaveRequest.count({ where: { origin: "REQUESTED", status: "APPROVED", decidedAt: noMesAtual } }),
    db.leaveRequest.count({ where: { origin: "REQUESTED", status: "REJECTED", decidedAt: noMesAtual } }),
    db.residentProfile.findMany({
      where: { user: { active: true } },
      orderBy: { user: { name: "asc" } },
      select: { userId: true, year: true, user: { select: { name: true } } },
    }),
  ]);

  // Quem decidiu (o pedido guarda só o id).
  const idsDecisores = [...new Set(registro.map((r) => r.decidedById).filter((x): x is string => !!x))];
  const decisores = new Map(
    (await db.user.findMany({ where: { id: { in: idsDecisores } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]),
  );

  // Folgas planejadas que os pedidos de troca substituem (para mostrar "de → para").
  const idsTrocadas = [...new Set([...pendentes, ...registro].map((x) => x.replacesId).filter((x): x is string => !!x))];
  const trocadas = new Map(
    (await db.leaveRequest.findMany({ where: { id: { in: idsTrocadas } }, select: { id: true, startDate: true } })).map((t) => [
      t.id,
      diaIso(t.startDate),
    ]),
  );

  // Contexto de cada pedido: o que o residente tem escalado no período e o efeito de aprovar.
  const contextos = await Promise.all(pendentes.map((x) => contextoDoPedido(x.residentId, x.startDate, x.endDate)));

  const params = (mudar: Record<string, string | undefined>) => {
    const atual: Record<string, string | undefined> = {
      mes: filtroMes === "todos" ? undefined : filtroMes,
      residente,
      decisao: filtroDecisao,
      ...mudar,
    };
    const q = new URLSearchParams(Object.entries(atual).filter((e): e is [string, string] => !!e[1]));
    return `/escalas/folgas${q.size ? `?${q}` : ""}`;
  };
  const opcoesMes = Array.from({ length: 13 }, (_, i) => mesVizinho(mesVizinho(mesAtual, 3), -i));

  return (
    <>
      <CabecalhoPagina
        titulo="Folgas"
        descricao="Pedidos dos residentes. Ao aprovar, a folga entra na Escala do mês e quem pediu é avisado."
        acoes={
          <dl className="flex flex-wrap gap-2">
            {[
              [pendentes.length, "aguardando", pendentes.length > 0],
              [aprovadosMes, `aprovado${aprovadosMes === 1 ? "" : "s"} em ${nomeDoMes(mesAtual).split(" ")[0]}`, false],
              [recusadosMes, `recusado${recusadosMes === 1 ? "" : "s"} em ${nomeDoMes(mesAtual).split(" ")[0]}`, false],
            ].map(([n, r, destaque]) => (
              <div key={String(r)} className="flex flex-col-reverse rounded-xl border border-line bg-surface px-3.5 py-2">
                <dt className="text-xs text-ink-muted">{r}</dt>
                <dd className={`text-lg font-semibold tabular-nums leading-tight tracking-tight ${destaque ? "text-warning" : "text-navy"}`}>{n}</dd>
              </div>
            ))}
          </dl>
        }
      />

      <section aria-labelledby="t-aguardando">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 id="t-aguardando" className="text-base font-semibold tracking-tight text-navy">
            Aguardando decisão
          </h2>
          {pendentes.length > 1 && <span className="text-xs text-ink-muted">mais antigos primeiro</span>}
        </div>
        {pendentes.length === 0 ? (
          <p className="flex items-center gap-2 rounded-2xl border border-line bg-surface px-5 py-4 text-sm text-ink-secondary shadow-card">
            <CircleCheck size={16} className="text-success" aria-hidden="true" />
            Nenhum pedido aguardando decisão.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {pendentes.map((x, i) => {
              const nome = x.resident.user.name;
              const primeiro = nome.split(" ")[0];
              const ini = diaIso(x.startDate);
              const fim = diaIso(x.endDate);
              const dias = diasDoPeriodo(ini, fim);
              const ctx = contextos[i];
              const trocada = x.replacesId ? trocadas.get(x.replacesId) : undefined;
              return (
                <li
                  key={x.id}
                  className="grid overflow-hidden rounded-2xl border border-line bg-surface shadow-card lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_11rem]"
                >
                  <div className="min-w-0 px-5 py-4">
                    <p className="flex items-center gap-2 text-sm font-semibold text-navy">
                      <EtiquetaAno ano={x.resident.year} />
                      {nome}
                    </p>
                    <p className="mt-2.5 text-xl font-semibold tracking-tight text-navy first-letter:uppercase">
                      {periodoCurto(ini, fim)}
                      <span className="ml-2 text-[13px] font-medium tracking-normal text-ink-muted">
                        {dias} dia{dias > 1 ? "s" : ""}
                      </span>
                    </p>
                    <p className="sr-only">{periodo(x.startDate, x.endDate)}</p>
                    <span
                      className={`mt-2 inline-flex rounded-md px-2 py-0.5 text-xs font-semibold ${
                        x.replacesId ? "bg-active text-petrol-text" : "bg-bg text-ink-secondary ring-1 ring-inset ring-line"
                      }`}
                    >
                      {x.leaveType}
                      {trocada && ` · de ${periodoCurto(trocada, trocada)} para ${periodoCurto(ini, fim)}`}
                    </span>
                    {x.justification ? (
                      <p className="mt-2.5 border-l-2 border-line pl-2.5 text-[13px] text-ink-secondary">{x.justification}</p>
                    ) : (
                      <p className="mt-2.5 text-[13px] italic text-ink-muted">Sem motivo informado.</p>
                    )}
                    <p className="mt-2.5 text-xs text-ink-muted">Pedido em {formatarDiaCalendario(x.createdAt)}</p>
                  </div>

                  <div className="min-w-0 border-t border-line px-5 py-4 lg:border-l lg:border-t-0">
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Nesses dias, {primeiro} tem</p>
                    {ctx.itens.length === 0 ? (
                      <p className="flex items-center gap-2 text-[13px] font-medium text-success">
                        <CircleCheck size={16} aria-hidden="true" />
                        Nada escalado. Aprovar não gera conflito.
                      </p>
                    ) : (
                      <>
                        <ul className="flex flex-col gap-1.5 text-[13px] text-ink">
                          {ctx.itens.map((it) => (
                            <li key={it.chave} className="flex flex-wrap items-center gap-2">
                              <span className={`rounded-md px-1.5 py-0.5 text-[11.5px] font-medium ${it.cor}`}>{it.rotulo}</span>
                              {it.texto}
                            </li>
                          ))}
                        </ul>
                        {ctx.avisos.length > 0 && (
                          <ul className="mt-2.5 flex flex-col gap-1.5">
                            {ctx.avisos.map((a) => (
                              <li key={a} className="flex items-start gap-2 rounded-lg bg-warning/10 px-2.5 py-2 text-xs text-warning">
                                <TriangleAlert size={14} className="mt-px shrink-0" aria-hidden="true" />
                                {a}
                              </li>
                            ))}
                          </ul>
                        )}
                      </>
                    )}
                  </div>

                  <div className="flex flex-col justify-center gap-2 border-t border-line px-5 py-4 lg:border-l lg:border-t-0">
                    <DecidirPedido id={x.id} nome={nome} />
                    <p className="text-center text-[11px] text-ink-muted">Recusar pede o motivo</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="t-registro" className="mt-8 overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 id="t-registro" className="text-base font-semibold tracking-tight text-navy">
            Registro
          </h2>
          <form method="get" className="flex flex-wrap items-center gap-2">
            {filtroDecisao && <input type="hidden" name="decisao" value={filtroDecisao} />}
            <label htmlFor="f-mes" className="sr-only">Mês</label>
            <select id="f-mes" name="mes" defaultValue={filtroMes} className="rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink">
              <option value="todos">Todos os meses</option>
              {opcoesMes.map((m) => (
                <option key={m} value={m} className="capitalize">
                  {nomeDoMes(m).replace(/^./, (c) => c.toUpperCase())}
                </option>
              ))}
            </select>
            <label htmlFor="f-residente" className="sr-only">Residente</label>
            <select id="f-residente" name="residente" defaultValue={residente ?? ""} className="rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink">
              <option value="">Todos os residentes</option>
              {residentes.map((r) => (
                <option key={r.userId} value={r.userId}>
                  {r.user.name} ({r.year})
                </option>
              ))}
            </select>
            <button type="submit" className="rounded-xl border border-line bg-surface px-3 py-2 text-sm font-medium text-navy hover:border-ink-muted/40">
              Filtrar
            </button>
            <nav aria-label="Decisão" className="inline-flex rounded-xl bg-line/70 p-1 text-[13px]">
              {[
                { v: undefined, r: "Todas" },
                { v: "APPROVED", r: "Aprovadas" },
                { v: "REJECTED", r: "Recusadas" },
              ].map((o) => {
                const ativo = filtroDecisao === o.v;
                return (
                  <Link
                    key={o.r}
                    href={params({ decisao: o.v })}
                    aria-current={ativo ? "page" : undefined}
                    className={`rounded-lg px-3 py-1 font-medium ${ativo ? "bg-surface text-navy shadow-sm" : "text-ink-secondary hover:text-navy"}`}
                  >
                    {o.r}
                  </Link>
                );
              })}
            </nav>
          </form>
        </div>

        {registro.length === 0 ? (
          <p className="px-5 py-6 text-sm text-ink-secondary">Nenhum pedido decidido com esses filtros.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[60rem] border-collapse text-left text-[13px]">
              <caption className="sr-only">Registro de pedidos de folga decididos ou cancelados</caption>
              <thead className="bg-bg/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  {["Residente", "Período", "Tipo e motivo", "Decisão", "Observação", "Decidido por"].map((h) => (
                    <th key={h} scope="col" className="border-b border-line px-4 py-2.5 font-semibold">{h}</th>
                  ))}
                  <th scope="col" className="border-b border-line px-4 py-2.5"><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                {registro.map((r) => {
                  const ini = diaIso(r.startDate);
                  const fim = diaIso(r.endDate);
                  const dias = diasDoPeriodo(ini, fim);
                  const trocada = r.replacesId ? trocadas.get(r.replacesId) : undefined;
                  return (
                    <tr key={r.id} className="align-top [&>td]:border-b [&>td]:border-line [&:last-child>td]:border-0">
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-2 font-semibold text-navy">
                          <EtiquetaAno ano={r.resident.year} />
                          {r.resident.user.name}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 tabular-nums text-ink">
                        {ini === fim ? dataCurta(ini).slice(0, 5) : `${dataCurta(ini).slice(0, 5)} a ${dataCurta(fim).slice(0, 5)}`}
                        <span className="block text-xs text-ink-muted">
                          {dias} dia{dias > 1 ? "s" : ""}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-ink">
                        {r.leaveType}
                        {trocada && <span className="block text-xs text-ink-muted">de {dataCurta(trocada).slice(0, 5)} para {dataCurta(ini).slice(0, 5)}</span>}
                        {r.justification && <span className="block text-xs text-ink-muted">{r.justification}</span>}
                      </td>
                      <td className="px-4 py-3">
                        <Selo status={r.status} rotulo={r.status === "CANCELLED" ? "Cancelado pelo residente" : undefined} />
                      </td>
                      <td className="max-w-64 px-4 py-3 text-xs text-ink-secondary">{r.decisionNote ?? "—"}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-ink">
                        {r.decidedById ? (decisores.get(r.decidedById) ?? "—") : "—"}
                        {r.decidedAt && <span className="block text-xs text-ink-muted">{fmtDataHora.format(r.decidedAt).replace(",", "")}</span>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {r.status === "APPROVED" && (
                          <Link href={`/escalas/mes?mes=${ini.slice(0, 7)}`} className="text-xs font-medium text-petrol-text hover:underline">
                            Ver na escala
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {totalRegistro > registro.length && (
          <Link
            href={`${params({})}${params({}).includes("?") ? "&" : "?"}quantos=${limite + POR_PAGINA}`}
            scroll={false}
            className="block border-t border-line py-3 text-center text-[13px] font-medium text-petrol-text hover:bg-bg/60"
          >
            Carregar mais {Math.min(POR_PAGINA, totalRegistro - registro.length)}
          </Link>
        )}
      </section>
    </>
  );
}

type ItemContexto = { chave: string; rotulo: string; texto: string; cor: string };

/** O que o residente tem escalado no período do pedido e os avisos do que muda se aprovar. */
async function contextoDoPedido(residenteId: string, inicio: Date, fim: Date) {
  const [plantoes, diarias, periodos] = await Promise.all([
    db.shiftAssignment.findMany({
      where: { residentId: residenteId, shift: { date: { gte: inicio, lte: fim } } },
      orderBy: { shift: { date: "asc" } },
      select: { id: true, shift: { select: { date: true, kind: true } } },
    }),
    db.dailyAssignment.findMany({
      where: { residentId: residenteId, date: { gte: inicio, lte: fim } },
      orderBy: { date: "asc" },
      select: { id: true, date: true, siteId: true, site: { select: { name: true, dailyCoverage: true } } },
    }),
    db.rotation.findMany({
      where: { residentId: residenteId, startDate: { lte: fim }, endDate: { gte: inicio } },
      select: { id: true, type: true, endDate: true, site: { select: { name: true, kind: true } } },
    }),
  ]);
  // Quantos estão escalados em cada local e dia (para saber se fica abaixo do mínimo).
  const contagens = await Promise.all(
    diarias.map((d) => db.dailyAssignment.count({ where: { siteId: d.siteId, date: d.date } })),
  );

  const dia = (d: Date) => `${SEMANA[d.getUTCDay()]} ${dataCurta(diaIso(d)).slice(0, 5)}`;
  const itens: ItemContexto[] = [
    ...periodos.map((x) => ({
      chave: x.id,
      rotulo: x.type === "VACATION" ? "Férias" : "Estágio",
      texto: `${x.type === "VACATION" ? "Férias" : (x.site?.name ?? "Estágio")}${x.site?.kind === "EXTERNAL" ? " (externo)" : ""}, até ${dataCurta(diaIso(x.endDate)).slice(0, 5)}`,
      cor: x.type === "VACATION" ? "bg-gold/25 text-navy" : "bg-bg text-ink-secondary ring-1 ring-inset ring-line",
    })),
    ...diarias.map((x) => ({
      chave: x.id,
      rotulo: x.site.name,
      texto: `${dia(x.date)}, 7h–19h`,
      cor: "bg-active text-petrol-text",
    })),
    ...plantoes.map((x) => ({
      chave: x.id,
      rotulo: x.shift.kind === "DAY" ? "Diurno" : "Noturno",
      texto: `${dia(x.shift.date)}, ${x.shift.kind === "DAY" ? "7h–19h" : "19h–22h"}`,
      cor: "bg-navy text-white",
    })),
  ];
  const avisos = avisosAoAprovar(
    diarias.map((d, i) => ({ dia: diaIso(d.date), local: d.site.name, cobertura: d.site.dailyCoverage, escalados: contagens[i] })),
    plantoes.map((x) => ({ dia: diaIso(x.shift.date), tipo: x.shift.kind })),
  );
  // Plantões e escalas diárias geram avisos; estágio sozinho é só contexto.
  return { itens, avisos };
}
