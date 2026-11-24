import type { Metadata } from "next";
import { FileDown } from "lucide-react";
import { exigirUsuario } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";
import { db } from "@/lib/db";
import { CabecalhoPagina, Cartao } from "@/components/ui/cabecalho-pagina";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { NavegadorMes } from "@/components/escala/navegador-mes";
import { ListaAlertas } from "@/components/escala/lista-alertas";
import { listarLocais, listarResidentes, mapasDeNomes } from "@/lib/escala/consultas";
import { dataCurta } from "@/lib/escala/descricao";
import { colunaAplicavel, diaDaSemanaNumero, diasEntre, ehDiaUtil, type TipoColuna } from "@/lib/escala/regras";
import { calcularAlertasDoMes, diaIso, limitesDoMes, normalizarMes, paraDate } from "@/lib/escala/servico";
import { publicarMes } from "@/server/escala-acoes";
import { CelulaEscala, type ItemCelula } from "./celula-escala";
import { FormularioPeriodoEscala } from "./formulario-periodo";

export const metadata: Metadata = { title: "Escala do mês" };

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

type Coluna = {
  id: string;
  tipo: TipoColuna;
  rotulo: string;
  /** Para plantões: tipo no banco. Para locais: id do local. */
  plantao?: "DAY" | "NIGHT";
  localId?: string;
};

export default async function EscalaDoMes({ searchParams }: PageProps<"/escalas/mes">) {
  const usuario = await exigirUsuario();
  const coordenacao = podeFazer(usuario.perfil, "escala.gerenciar");

  const p = await searchParams;
  const mes = normalizarMes(p.mes);
  const filtroResidente = typeof p.residente === "string" ? p.residente : "";
  const { inicio, fim } = limitesDoMes(mes);
  const intervalo = { gte: paraDate(inicio), lte: paraDate(fim) };
  const somentePublicado = coordenacao ? {} : { status: "PUBLISHED" as const };

  const [locais, atribuicoesPlantao, diarias, feriadosDb, residentes, alertas, nomes, historico, folgasDb] = await Promise.all([
    listarLocais("DAILY"),
    db.shiftAssignment.findMany({
      where: { shift: { date: intervalo }, ...somentePublicado },
      select: {
        id: true,
        status: true,
        residentId: true,
        shift: { select: { date: true, kind: true } },
        resident: { select: { user: { select: { name: true } } } },
      },
      orderBy: { createdAt: "asc" },
    }),
    db.dailyAssignment.findMany({
      where: { date: intervalo, ...somentePublicado },
      select: {
        id: true,
        date: true,
        siteId: true,
        status: true,
        residentId: true,
        resident: { select: { user: { select: { name: true } } } },
      },
      orderBy: { createdAt: "asc" },
    }),
    db.holiday.findMany({ where: { date: intervalo } }),
    listarResidentes(),
    coordenacao ? calcularAlertasDoMes(mes) : Promise.resolve([]),
    mapasDeNomes(),
    coordenacao
      ? db.schedulePublication.findMany({ where: { month: mes }, orderBy: { publishedAt: "desc" }, take: 5 })
      : Promise.resolve([]),
    // Folgas aprovadas e planejadas. Folga planejada só aparece para todos depois de publicada a escala de origem.
    db.leaveRequest.findMany({
      where: {
        status: "APPROVED",
        startDate: { lte: intervalo.lte },
        endDate: { gte: intervalo.gte },
        ...(coordenacao ? {} : { OR: [{ shiftAssignmentId: null }, { shiftAssignment: { status: "PUBLISHED" as const } }] }),
      },
      select: {
        id: true,
        startDate: true,
        endDate: true,
        origin: true,
        residentId: true,
        resident: { select: { user: { select: { name: true } } } },
      },
    }),
  ]);

  const colunas: Coluna[] = [
    ...locais.map((l) => ({ id: `LOCAL:${l.id}`, tipo: "LOCAL" as const, rotulo: l.name, localId: l.id })),
    { id: "DAY", tipo: "DAY", rotulo: "Diurno 7h–19h", plantao: "DAY" },
    { id: "NIGHT", tipo: "NIGHT", rotulo: "Noturno 19h–22h", plantao: "NIGHT" },
  ];

  const feriados = new Map(feriadosDb.map((f) => [diaIso(f.date), f.name]));
  const feriadosSet = new Set(feriados.keys());

  // Alertas que apontam para um residente em um dia marcam a pessoa na célula.
  const alertaPorResidenteDia = new Set(
    alertas.filter((a) => a.residenteId && a.data).map((a) => `${a.residenteId}|${a.data}`),
  );

  function itensDaCelula(c: Coluna, d: string): ItemCelula[] {
    if (c.tipo === "LOCAL") {
      return diarias
        .filter((x) => diaIso(x.date) === d && x.siteId === c.localId)
        .map((x) => ({
          id: x.id,
          tipo: "diaria" as const,
          nome: x.resident.user.name,
          rascunho: x.status === "DRAFT",
          alerta: alertaPorResidenteDia.has(`${x.residentId}|${d}`),
        }));
    }
    return atribuicoesPlantao
      .filter((x) => diaIso(x.shift.date) === d && x.shift.kind === c.plantao)
      .map((x) => ({
        id: x.id,
        tipo: "plantao" as const,
        nome: x.resident.user.name,
        rascunho: x.status === "DRAFT",
        alerta: alertaPorResidenteDia.has(`${x.residentId}|${d}`),
      }));
  }

  function folgasDoDia(d: string) {
    return folgasDb
      .filter((f) => diaIso(f.startDate) <= d && diaIso(f.endDate) >= d)
      .filter((f) => !filtroResidente || f.residentId === filtroResidente)
      .map((f) => ({
        id: f.id,
        tipo: "folga" as const,
        nome: f.resident.user.name,
        rascunho: false,
        alerta: false,
        detalhe:
          f.origin === "PLANNED"
            ? "planejada"
            : diaIso(f.endDate) !== diaIso(f.startDate)
              ? `até ${dataCurta(diaIso(f.endDate)).slice(0, 5)}`
              : undefined,
      }));
  }

  const rascunhos =
    atribuicoesPlantao.filter((x) => x.status === "DRAFT").length + diarias.filter((x) => x.status === "DRAFT").length;

  const dias = diasEntre(inicio, fim).filter((d) => {
    if (!filtroResidente) return true;
    return (
      atribuicoesPlantao.some((x) => diaIso(x.shift.date) === d && x.residentId === filtroResidente) ||
      diarias.some((x) => diaIso(x.date) === d && x.residentId === filtroResidente) ||
      folgasDb.some((f) => f.residentId === filtroResidente && diaIso(f.startDate) <= d && diaIso(f.endDate) >= d)
    );
  });

  const residentesLista = residentes.map((r) => ({ id: r.id, nome: r.nome, ano: r.ano }));

  return (
    <>
      <CabecalhoPagina
        titulo="Escala do mês"
        descricao={
          coordenacao
            ? "Quem está em cada lugar em cada dia: escalas diárias e plantões diurnos e noturnos."
            : "Escala publicada do mês."
        }
      />

      <NavegadorMes
        mes={mes}
        montarHref={(m) => `/escalas/mes?mes=${m}${filtroResidente ? `&residente=${filtroResidente}` : ""}`}
        acao={
          <a
            href={`/escalas/mes/pdf?mes=${mes}`}
            download
            className="inline-flex items-center gap-2 rounded-lg border border-navy px-4 py-2 text-sm font-medium text-navy hover:bg-surface"
          >
            <FileDown size={16} aria-hidden="true" />
            Exportar PDF
          </a>
        }
      />

      <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
        <input type="hidden" name="mes" value={mes} />
        <div>
          <label htmlFor="f-res" className="block text-xs font-medium text-navy">Ver só os dias de</label>
          <select id="f-res" name="residente" defaultValue={filtroResidente} className="mt-1 rounded-lg border border-line bg-surface px-3 py-2 text-sm">
            <option value="">Todos os residentes</option>
            {residentes.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
          </select>
        </div>
        <button type="submit" className="rounded-lg border border-navy px-4 py-2 text-sm font-medium text-navy hover:bg-bg">
          Filtrar
        </button>
      </form>

      {coordenacao && (
        <div className="mb-4 flex flex-col gap-3">
          <p className="rounded-lg border border-line bg-surface px-4 py-3 text-sm text-ink-secondary">
            <strong className="text-navy">Como escalar:</strong> em cada dia, clique em <strong>Adicionar</strong> (ou{" "}
            <strong>Mais um</strong>) na coluna desejada, escolha o residente e confirme. Dá para colocar quantos residentes
            forem necessários em cada célula. Em dia útil valem Endoscopia, Ambulatório e Noturno; em fim de semana e
            feriado, Diurno e Noturno. A coluna Folga mostra quem está de folga e também aceita adicionar ou remover. Itens em <em>itálico</em> são rascunho (só a coordenação vê) até você clicar em
            &quot;Publicar escala do mês&quot;.
          </p>
          <ListaAlertas alertas={alertas} residentes={nomes.residentes} locais={nomes.locais} />
        </div>
      )}

      <div className="relative overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
        <table className="w-full min-w-[1060px] table-fixed border-collapse text-left text-xs">
          <caption className="sr-only">Escala de {mes}</caption>
          <thead className="border-b border-line text-ink-secondary">
            <tr>
              <th scope="col" className="w-24 px-3 py-2.5 font-medium">Dia</th>
              <th scope="col" className="w-44 px-3 py-2.5 font-medium">Folga</th>
              {colunas.map((c) => (
                <th key={c.id} scope="col" className="px-3 py-2.5 font-medium">{c.rotulo}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {dias.length === 0 && (
              <tr><td colSpan={colunas.length + 2} className="px-3 py-6 text-center text-ink-muted">Nenhum dia encontrado.</td></tr>
            )}
            {dias.map((d) => {
              const util = ehDiaUtil(d, feriadosSet);
              const feriado = feriados.get(d);
              return (
                <tr key={d} className={`border-b border-line align-top last:border-0 ${util ? "" : "bg-bg/70"}`}>
                  <th scope="row" className="px-3 py-2 text-left font-medium text-navy">
                    {dataCurta(d).slice(0, 5)} <span className="text-xs font-normal capitalize text-ink-muted">{SEMANA[diaDaSemanaNumero(d)]}</span>
                    {feriado && <div className="text-[11px] font-normal text-danger">{feriado}</div>}
                  </th>
                  <td className="px-3 py-2">
                    <CelulaEscala
                      coluna="FOLGA"
                      rotuloColuna="Folga"
                      data={d}
                      itens={folgasDoDia(d)}
                      residentes={residentesLista}
                      editavel={coordenacao}
                    />
                  </td>
                  {colunas.map((c) => {
                    const aplicavel = colunaAplicavel(c.tipo, d, feriadosSet);
                    const itens = itensDaCelula(c, d);
                    const cobertura =
                      c.tipo === "LOCAL" ? (locais.find((l) => l.id === c.localId)?.dailyCoverage ?? 0) : 0;
                    const faltando = coordenacao && aplicavel && cobertura > 0 && itens.length < cobertura;
                    if (!aplicavel && itens.length === 0) {
                      return <td key={c.id} className="px-3 py-2 text-ink-muted" aria-label="Não se aplica">—</td>;
                    }
                    return (
                      <td key={c.id} className={`px-3 py-2 ${faltando ? "bg-warning/10" : ""}`}>
                        <CelulaEscala
                          coluna={c.id}
                          rotuloColuna={c.rotulo}
                          data={d}
                          itens={itens}
                          residentes={residentesLista}
                          editavel={coordenacao && aplicavel}
                        />
                        {faltando && <p className="mt-1 text-[11px] font-medium text-warning">Falta residente</p>}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {coordenacao && (
        <div className="mt-6 grid gap-6 xl:grid-cols-2">
          <Cartao titulo="Escalar o mesmo residente em vários dias">
            <FormularioPeriodoEscala
              colunas={[...colunas.map((c) => ({ id: c.id, rotulo: c.rotulo })), { id: "FOLGA", rotulo: "Folga" }]}
              residentes={residentesLista}
              dataInicial={inicio}
            />
          </Cartao>
          <Cartao titulo="Publicação">
            <p>
              {rascunhos > 0
                ? `${rascunhos} item(ns) em rascunho neste mês (visíveis só à coordenação).`
                : "Não há itens em rascunho neste mês."}
            </p>
            <div className="mt-3">
              <BotaoAcao
                acao={publicarMes.bind(null, mes)}
                rotulo="Publicar escala do mês"
                variante="primario"
                mostrarSucesso
                tituloConfirmacao="Publicar a escala do mês?"
                confirmacao="Residentes e preceptores passarão a ver tudo o que está em rascunho neste mês."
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
                    {" — "}{h.shifts} de plantão, {h.dailyAssignments} de escala diária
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
