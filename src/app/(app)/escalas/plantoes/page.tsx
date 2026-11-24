import type { Metadata } from "next";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { exigirUsuario } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";
import { db } from "@/lib/db";
import { formatarDiaCalendario } from "@/lib/datas";
import { CabecalhoPagina, Cartao } from "@/components/ui/cabecalho-pagina";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { NavegadorMes } from "@/components/escala/navegador-mes";
import { ListaAlertas } from "@/components/escala/lista-alertas";
import { listarLocais, listarResidentes, mapasDeNomes } from "@/lib/escala/consultas";
import { ROTULO_CURTO_PLANTAO, ROTULO_TIPO_PLANTAO, dataCurta } from "@/lib/escala/descricao";
import { diaDaSemanaNumero, diasEntre } from "@/lib/escala/regras";
import { calcularAlertasDoMes, diaIso, limitesDoMes, normalizarMes, paraDate } from "@/lib/escala/servico";
import { excluirPlantao, publicarMes, removerAtribuicao } from "@/server/escala-acoes";
import { FormularioPlantoes } from "./formulario-plantoes";
import { AtribuirResidente } from "./atribuir-residente";

export const metadata: Metadata = { title: "Plantões" };

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const TIPOS = ["DAY", "NIGHT", "STANDBY"] as const;

function texto(v: string | string[] | undefined): string {
  return typeof v === "string" ? v : "";
}

export default async function Plantoes({ searchParams }: PageProps<"/escalas/plantoes">) {
  const usuario = await exigirUsuario();
  const coordenacao = podeFazer(usuario.perfil, "escala.gerenciar");

  const p = await searchParams;
  const mes = normalizarMes(p.mes);
  const vista = texto(p.vista) === "lista" ? "lista" : "calendario";
  const filtroLocal = texto(p.local);
  const filtroResidente = texto(p.residente);
  const filtroTipo = (TIPOS as readonly string[]).includes(texto(p.tipo)) ? texto(p.tipo) : "";
  const { inicio, fim } = limitesDoMes(mes);
  const diaSelecionado = /^\d{4}-\d{2}-\d{2}$/.test(texto(p.dia)) && texto(p.dia).startsWith(mes) ? texto(p.dia) : "";

  function href(extra: Record<string, string>) {
    const q = new URLSearchParams();
    const base: Record<string, string> = {
      mes,
      vista,
      local: filtroLocal,
      residente: filtroResidente,
      tipo: filtroTipo,
      dia: diaSelecionado,
      ...extra,
    };
    for (const [k, v] of Object.entries(base)) if (v) q.set(k, v);
    return `/escalas/plantoes?${q.toString()}`;
  }

  const [plantoes, feriadosDb, locais, residentes, alertas, nomes, historico] = await Promise.all([
    db.shift.findMany({
      where: {
        date: { gte: paraDate(inicio), lte: paraDate(fim) },
        ...(coordenacao ? {} : { status: "PUBLISHED" as const }),
        ...(filtroLocal ? { siteId: filtroLocal } : {}),
        ...(filtroTipo ? { kind: filtroTipo as (typeof TIPOS)[number] } : {}),
        ...(filtroResidente ? { assignments: { some: { residentId: filtroResidente } } } : {}),
      },
      orderBy: [{ date: "asc" }, { kind: "asc" }],
      select: {
        id: true,
        date: true,
        kind: true,
        slots: true,
        status: true,
        site: { select: { id: true, name: true } },
        assignments: {
          select: { id: true, residentId: true, resident: { select: { year: true, user: { select: { name: true } } } } },
        },
      },
    }),
    db.holiday.findMany({ where: { date: { gte: paraDate(inicio), lte: paraDate(fim) } } }),
    listarLocais("SHIFT"),
    listarResidentes(),
    coordenacao ? calcularAlertasDoMes(mes) : Promise.resolve([]),
    mapasDeNomes(),
    coordenacao
      ? db.schedulePublication.findMany({ where: { month: mes }, orderBy: { publishedAt: "desc" }, take: 5 })
      : Promise.resolve([]),
  ]);

  const feriados = new Map(feriadosDb.map((f) => [diaIso(f.date), f.name]));
  const comAlerta = new Set(alertas.flatMap((a) => a.referencias));
  const rascunhos = plantoes.filter((s) => s.status === "DRAFT").length;

  const dias = diasEntre(inicio, fim);
  const vazios = diaDaSemanaNumero(inicio);
  const celulas: (string | null)[] = [...Array<null>(vazios).fill(null), ...dias];
  while (celulas.length % 7 !== 0) celulas.push(null);

  const doDia = (d: string) => plantoes.filter((s) => diaIso(s.date) === d);

  return (
    <>
      <CabecalhoPagina
        titulo="Plantões"
        descricao={
          coordenacao
            ? "Monte os plantões do mês, atribua residentes e publique. Em rascunho, só a coordenação vê."
            : "Plantões publicados do mês."
        }
      />

      <NavegadorMes mes={mes} montarHref={(m) => href({ mes: m, dia: "" })} />

      <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
        <input type="hidden" name="mes" value={mes} />
        <input type="hidden" name="vista" value={vista} />
        <div>
          <label htmlFor="f-local" className="block text-xs font-medium text-navy">Local</label>
          <select id="f-local" name="local" defaultValue={filtroLocal} className="mt-1 rounded-md border border-line bg-surface px-3 py-2 text-sm">
            <option value="">Todos</option>
            {locais.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="f-res" className="block text-xs font-medium text-navy">Residente</label>
          <select id="f-res" name="residente" defaultValue={filtroResidente} className="mt-1 rounded-md border border-line bg-surface px-3 py-2 text-sm">
            <option value="">Todos</option>
            {residentes.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="f-tipo" className="block text-xs font-medium text-navy">Tipo</label>
          <select id="f-tipo" name="tipo" defaultValue={filtroTipo} className="mt-1 rounded-md border border-line bg-surface px-3 py-2 text-sm">
            <option value="">Todos</option>
            {TIPOS.map((t) => <option key={t} value={t}>{ROTULO_TIPO_PLANTAO[t]}</option>)}
          </select>
        </div>
        <button type="submit" className="rounded-md border border-navy px-4 py-2 text-sm font-medium text-navy hover:bg-bg">
          Filtrar
        </button>
        <div className="ml-auto flex gap-1 text-sm" role="group" aria-label="Forma de exibição">
          <Link href={href({ vista: "calendario" })} aria-current={vista === "calendario" ? "true" : undefined}
            className={`rounded-md px-3 py-2 ${vista === "calendario" ? "bg-active font-medium text-petrol" : "text-ink-secondary hover:bg-surface"}`}>
            Calendário
          </Link>
          <Link href={href({ vista: "lista" })} aria-current={vista === "lista" ? "true" : undefined}
            className={`rounded-md px-3 py-2 ${vista === "lista" ? "bg-active font-medium text-petrol" : "text-ink-secondary hover:bg-surface"}`}>
            Lista
          </Link>
        </div>
      </form>

      {coordenacao && (
        <div className="mb-4 flex flex-col gap-3">
          <p className="rounded-md border border-line bg-surface px-4 py-3 text-sm text-ink-secondary">
            <strong className="text-navy">Como atribuir:</strong> 1) crie os plantões do mês em &quot;Criar plantões&quot; (no fim da
            página); 2) <strong>clique em um dia do calendário</strong> (ou na data, na vista Lista) para abrir o painel do dia
            e escolher o residente em &quot;Atribuir residente&quot;; 3) confira os alertas e use &quot;Publicar escala do mês&quot;.
            Escalas de Endoscopia e Ambulatório ficam em Escalas diárias.
          </p>
          <ListaAlertas alertas={alertas} residentes={nomes.residentes} locais={nomes.locais} />
        </div>
      )}

      {vista === "calendario" ? (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full min-w-[820px] table-fixed border-collapse text-xs">
            <caption className="sr-only">Calendário de plantões</caption>
            <thead className="border-b border-line text-ink-secondary">
              <tr>
                {SEMANA.map((s) => <th key={s} scope="col" className="px-2 py-2 text-left font-medium capitalize">{s}</th>)}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: celulas.length / 7 }, (_, semana) => (
                <tr key={semana} className="border-b border-line last:border-0">
                  {celulas.slice(semana * 7, semana * 7 + 7).map((d, i) => {
                    if (!d) return <td key={i} className="h-24 bg-bg/60 align-top" />;
                    const lista = doDia(d);
                    const feriado = feriados.get(d);
                    const selecionado = d === diaSelecionado;
                    return (
                      <td key={d} className={`h-24 align-top p-1.5 ${selecionado ? "bg-active" : ""}`}>
                        <Link href={`${href({ dia: d })}#plantoes-do-dia`} className="block rounded p-0.5 hover:bg-bg" aria-label={`Dia ${dataCurta(d)}${feriado ? `, feriado: ${feriado}` : ""}`}>
                          <span className={`font-semibold ${feriado ? "text-danger" : "text-navy"}`}>{Number(d.slice(8))}</span>
                          {feriado && <span className="ml-1 truncate text-[10px] text-danger">{feriado}</span>}
                        </Link>
                        <div className="mt-1 flex flex-col gap-0.5">
                          {lista.slice(0, 3).map((s) => (
                            <span
                              key={s.id}
                              className={`flex items-center gap-1 truncate rounded px-1 py-0.5 ${
                                s.status === "DRAFT" ? "border border-dashed border-ink-muted" : "border border-transparent"
                              } ${s.assignments.length >= s.slots ? "bg-active text-petrol" : "bg-warning/10 text-warning"}`}
                              title={`${ROTULO_TIPO_PLANTAO[s.kind]} · ${s.site.name} · ${s.assignments.length}/${s.slots}${s.status === "DRAFT" ? " (rascunho)" : ""}`}
                            >
                              {comAlerta.has(s.id) && <TriangleAlert size={11} aria-label="Com alerta" />}
                              {ROTULO_CURTO_PLANTAO[s.kind]} {s.assignments.length}/{s.slots}
                            </span>
                          ))}
                          {lista.length > 3 && <span className="text-[10px] text-ink-muted">+{lista.length - 3}</span>}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full min-w-[720px] text-left text-sm">
            <caption className="sr-only">Lista de plantões do mês</caption>
            <thead className="border-b border-line text-ink-secondary">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Data</th>
                <th scope="col" className="px-4 py-3 font-medium">Tipo</th>
                <th scope="col" className="px-4 py-3 font-medium">Local</th>
                <th scope="col" className="px-4 py-3 font-medium">Vagas</th>
                <th scope="col" className="px-4 py-3 font-medium">Residentes</th>
              </tr>
            </thead>
            <tbody>
              {plantoes.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-ink-muted">Nenhum plantão neste mês.</td></tr>
              )}
              {plantoes.map((s) => (
                <tr key={s.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-2.5">
                    <Link href={`${href({ vista: "calendario", dia: diaIso(s.date) })}#plantoes-do-dia`} className="font-medium text-petrol underline-offset-2 hover:underline">
                      {formatarDiaCalendario(s.date)}
                    </Link>
                    {feriados.get(diaIso(s.date)) && <div className="text-xs text-danger">{feriados.get(diaIso(s.date))}</div>}
                  </td>
                  <td className="px-4 py-2.5">
                    {ROTULO_TIPO_PLANTAO[s.kind]}
                    {s.status === "DRAFT" && <span className="ml-2 text-xs text-ink-muted">(rascunho)</span>}
                  </td>
                  <td className="px-4 py-2.5">{s.site.name}</td>
                  <td className="px-4 py-2.5">{s.assignments.length}/{s.slots}</td>
                  <td className="px-4 py-2.5 text-ink-secondary">
                    {s.assignments.map((a) => a.resident.user.name).join(", ") || "—"}
                    {comAlerta.has(s.id) && <TriangleAlert size={14} className="ml-1 inline text-warning" aria-label="Com alerta" />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {diaSelecionado && (
        <section id="plantoes-do-dia" className="mt-6 scroll-mt-4" aria-label={`Plantões de ${dataCurta(diaSelecionado)}`}>
          <Cartao titulo={`Plantões de ${dataCurta(diaSelecionado)}${feriados.get(diaSelecionado) ? ` · ${feriados.get(diaSelecionado)}` : ""}`}>
            {doDia(diaSelecionado).length === 0 ? (
              <p>Nenhum plantão neste dia.</p>
            ) : (
              <ul className="divide-y divide-line">
                {doDia(diaSelecionado).map((s) => (
                  <li key={s.id} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-medium text-navy">
                        {ROTULO_TIPO_PLANTAO[s.kind]} · {s.site.name} · {s.assignments.length}/{s.slots} vagas
                        {s.status === "DRAFT" && <span className="ml-2 text-xs font-normal text-ink-muted">(rascunho)</span>}
                      </div>
                      {coordenacao && (
                        <BotaoAcao acao={excluirPlantao.bind(null, s.id)} rotulo="Excluir plantão" variante="discreto"
                          perigo confirmacao="Excluir este plantão e as atribuições dele?" />
                      )}
                    </div>
                    <ul className="mt-2 flex flex-col gap-1.5">
                      {s.assignments.map((a) => (
                        <li key={a.id} className="flex items-center justify-between gap-2">
                          <span>{a.resident.user.name} <span className="text-xs text-ink-muted">{a.resident.year}</span></span>
                          {coordenacao && (
                            <BotaoAcao acao={removerAtribuicao.bind(null, a.id)} rotulo="Remover" variante="discreto" />
                          )}
                        </li>
                      ))}
                      {s.assignments.length === 0 && <li className="text-ink-muted">Ninguém atribuído.</li>}
                    </ul>
                    {coordenacao && s.assignments.length < s.slots && (
                      <div className="mt-3">
                        <AtribuirResidente
                          plantaoId={s.id}
                          residentes={residentes.filter((r) => !s.assignments.some((a) => a.residentId === r.id))}
                        />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
        </section>
      )}

      {coordenacao && (
        <div className="mt-6 grid gap-6 xl:grid-cols-2">
          <Cartao titulo="Criar plantões">
            <FormularioPlantoes locais={locais.map((l) => ({ id: l.id, nome: l.name }))} dataInicial={diaSelecionado || inicio} />
          </Cartao>
          <Cartao titulo="Publicação">
            <p>
              {rascunhos > 0
                ? `${rascunhos} plantão(ões) em rascunho neste mês (visíveis só à coordenação).`
                : "Não há plantões em rascunho neste mês."}
            </p>
            <div className="mt-3">
              <BotaoAcao
                acao={publicarMes.bind(null, mes)}
                rotulo="Publicar escala do mês"
                variante="primario"
                mostrarSucesso
                confirmacao="Publicar a escala deste mês? Residentes e preceptores passarão a vê-la."
              />
            </div>
            <h3 className="mb-1 mt-5 text-sm font-semibold text-navy">Histórico de publicações</h3>
            {historico.length === 0 ? (
              <p>Nenhuma publicação neste mês.</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {historico.map((h) => (
                  <li key={h.id}>
                    {new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(h.publishedAt)}
                    {" — "}{h.shifts} plantão(ões), {h.dailyAssignments} dia(s) de escala diária
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
        </div>
      )}
    </>
  );
}
