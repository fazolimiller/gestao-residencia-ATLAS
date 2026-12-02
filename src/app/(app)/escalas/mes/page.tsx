import type { Metadata } from "next";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { CircleHelp, FileDown } from "lucide-react";
import { exigirUsuario } from "@/lib/auth/sessao";
import { editorDaEscala } from "@/lib/escala/editor-servidor";
import { isoParaBr } from "@/lib/datas";
import { db } from "@/lib/db";
import { CabecalhoPagina, Cartao } from "@/components/ui/cabecalho-pagina";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { NavegadorMes } from "@/components/escala/navegador-mes";
import { ListaAlertas } from "@/components/escala/lista-alertas";
import { LegendaAnos } from "@/components/escala/etiqueta-ano";
import { hojeBrasil, SEMANA_CURTA, ddmm } from "@/lib/datas";
import { listarLocais, listarResidentes, mapasDeNomes } from "@/lib/escala/consultas";
import { dataCurta } from "@/lib/escala/descricao";
import { colunaAplicavel, diaDaSemanaNumero, diasEntre, ehDiaUtil, ehDomingo, type TipoColuna } from "@/lib/escala/regras";
import { calcularAlertasDoMes, diaIso, limitesDoMes, normalizarMes, paraDate } from "@/lib/escala/servico";
import { publicarMes } from "@/server/escala-acoes";
import { folgaCobreTurno, type MeioTurno } from "@/lib/escala/folga-turno";
import { CelulaEscala, type ItemCelula } from "./celula-escala";
import { FormularioPeriodoEscala } from "./formulario-periodo";
import { EscalaCelular, type DiaFaixa } from "./escala-celular";
import { QuadroEscala } from "./quadro-escala";
import { Segmentado } from "@/components/ui/segmentado";

export const metadata: Metadata = { title: "Escala do mês" };

const SEMANA = SEMANA_CURTA;
// Tabela do computador: todas as colunas com a mesma largura (a confortável cabe o nome inteiro).
const LARGURA_DIA = 96;
const LARGURA_CONFORTAVEL = 184;
const LARGURA_COMPACTA = 150;
// Cabeçalho preso no alto do quadro (o canto "Dia" também fica preso à esquerda).
const CAB = "sticky z-20 border-b border-line bg-surface px-3 py-2.5 align-top";
const CAB_CANTO = "left-0 z-30 shadow-[1px_0_0_var(--atlas-border)]";
const SEMANA_LONGA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

type Coluna = {
  id: string;
  tipo: TipoColuna;
  rotulo: string;
  /** Para plantões: tipo no banco. Para locais: id do local. */
  plantao?: "DAY" | "MORNING" | "NIGHT";
  localId?: string;
};

export default async function EscalaDoMes({ searchParams }: PageProps<"/escalas/mes">) {
  const usuario = await exigirUsuario();
  // Coordenação: edita, vê rascunhos, alertas e publica. Residente liberado: edita só o publicado, e o
  // que altera entra publicado na hora (ver `src/lib/escala/liberacao.ts`).
  const editor = await editorDaEscala(usuario);
  const coordenacao = editor.coordenacao;
  const podeEditar = coordenacao || editor.liberado;

  const p = await searchParams;
  const mes = normalizarMes(p.mes);
  const filtroResidente = typeof p.residente === "string" ? p.residente : "";
  // Tabela do computador: densidade (confortável mostra o nome inteiro) e fins de semana vazios recolhidos.
  const compacta = p.densidade === "compacta";
  const mostrarFdsVazio = p.fds === "mostrar";
  const hrefCom = (mudar: Record<string, string | null>) => {
    const q = new URLSearchParams({ mes, ...(filtroResidente ? { residente: filtroResidente } : {}), ...(compacta ? { densidade: "compacta" } : {}), ...(mostrarFdsVazio ? { fds: "mostrar" } : {}) });
    for (const [k, v] of Object.entries(mudar)) {
      if (v === null) q.delete(k);
      else q.set(k, v);
    }
    return `/escalas/mes?${q}`;
  };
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
    // Quem edita vê os alertas; o residente liberado, só os do que está publicado.
    podeEditar ? calcularAlertasDoMes(mes, { somentePublicado: !coordenacao }) : Promise.resolve([]),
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
        period: true,
        residentId: true,
        resident: { select: { user: { select: { name: true } } } },
      },
    }),
  ]);

  // Ordem na tela (e no PDF): escala diária, Noturno, Folga e, por último, Rotina (sábado e feriado).
  const colunas: Coluna[] = [
    ...locais.map((l) => ({ id: `LOCAL:${l.id}`, tipo: "LOCAL" as const, rotulo: l.name, localId: l.id })),
    { id: "NIGHT", tipo: "NIGHT", rotulo: "Noturno 19h–22h", plantao: "NIGHT" },
    { id: "MORNING", tipo: "MORNING", rotulo: "Rotina 7h–13h", plantao: "MORNING" },
    { id: "DAY", tipo: "DAY", rotulo: "Rotina 7h–19h", plantao: "DAY" },
  ];

  const feriados = new Map(feriadosDb.map((f) => [diaIso(f.date), f.name]));
  const feriadosSet = new Set(feriados.keys());

  // Alertas que apontam para um residente em um dia marcam a pessoa na célula.
  const alertaPorResidenteDia = new Set(
    alertas.filter((a) => a.residenteId && a.data).map((a) => `${a.residenteId}|${a.data}`),
  );

  const anoPorResidente = new Map(residentes.map((r) => [r.id, r.ano]));

  function itensDaCelula(c: Coluna, d: string): ItemCelula[] {
    if (c.tipo === "LOCAL") {
      return diarias
        .filter((x) => diaIso(x.date) === d && x.siteId === c.localId)
        .map((x) => ({
          id: x.id,
          tipo: "diaria" as const,
          nome: x.resident.user.name,
          ano: anoPorResidente.get(x.residentId),
          residenteId: x.residentId,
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
        ano: anoPorResidente.get(x.residentId),
        residenteId: x.residentId,
        rascunho: x.status === "DRAFT",
        alerta: alertaPorResidenteDia.has(`${x.residentId}|${d}`),
      }));
  }

  /** Folgas do dia na coluna do meio turno; a do dia inteiro entra nas duas colunas. */
  function folgasDoDia(d: string, meio: MeioTurno) {
    return folgasDb
      .filter((f) => diaIso(f.startDate) <= d && diaIso(f.endDate) >= d && folgaCobreTurno(f.period, meio))
      .filter((f) => !filtroResidente || f.residentId === filtroResidente)
      .map((f) => ({
        id: f.id,
        tipo: "folga" as const,
        nome: f.resident.user.name,
        ano: anoPorResidente.get(f.residentId),
        residenteId: f.residentId,
        rascunho: false,
        alerta: false,
        detalhe:
          f.origin === "PLANNED"
            ? "planejada"
            : diaIso(f.endDate) !== diaIso(f.startDate)
              ? `até ${ddmm(diaIso(f.endDate))}`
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
  const colunasLocais = colunas.filter((c) => c.tipo === "LOCAL");
  const colunaNoturno = colunas.find((c) => c.tipo === "NIGHT")!;
  const colunasRotina = colunas.filter((c) => c.tipo === "MORNING" || c.tipo === "DAY");
  const hoje = hojeBrasil();
  // Dia + colunas (as duas de rotina inclusive) + as duas de folga (7h–13h e 13h–19h).
  const totalColunas = colunas.length + 3;
  const larguraColuna = compacta ? LARGURA_COMPACTA : LARGURA_CONFORTAVEL;

  // Separadores de semana: uma linha antes do primeiro dia listado e antes de cada domingo.
  function semanaDe(d: string) {
    const dom = diaDaSemanaNumero(d);
    const inicioSemana = diasEntre(inicio, d).at(-1 - dom) ?? inicio;
    const fimSemana = diasEntre(d, fim)[6 - dom] ?? fim;
    return `Semana de ${ddmm(inicioSemana < inicio ? inicio : inicioSemana)} a ${ddmm(fimSemana)}`;
  }

  const coberturaDe = (c: Coluna) => (c.tipo === "LOCAL" ? (locais.find((l) => l.id === c.localId)?.dailyCoverage ?? 0) : 0);

  function conteudoCelula(c: Coluna, d: string, aplicavel: boolean, grande = false) {
    return (
      <CelulaEscala
        coluna={c.id}
        rotuloColuna={c.rotulo}
        data={d}
        itens={itensDaCelula(c, d)}
        residentes={residentesLista}
        editavel={podeEditar && aplicavel}
        cobertura={podeEditar && aplicavel ? coberturaDe(c) : 0}
        grande={grande}
        nomeInteiro={!compacta}
        contador={grande}
      />
    );
  }

  function celula(c: Coluna, d: string, aplicavel: boolean) {
    return (
      <td key={c.id} className="relative border-l border-line px-2.5 py-2">
        {conteudoCelula(c, d, aplicavel)}
      </td>
    );
  }

  const FOLGAS = [
    { coluna: "FOLGA_MANHA", rotulo: "Folga 7h–13h", meio: "MORNING", horario: "7h–13h" },
    { coluna: "FOLGA_TARDE", rotulo: "Folga 13h–19h", meio: "AFTERNOON", horario: "13h–19h" },
  ] as const;

  function diaSemNada(d: string) {
    return (
      colunas.every((c) => itensDaCelula(c, d).length === 0) &&
      folgasDoDia(d, "MORNING").length === 0 &&
      folgasDoDia(d, "AFTERNOON").length === 0
    );
  }

  function domingoSemNada(d: string) {
    return ehDomingo(d) && diaSemNada(d);
  }

  // Celular: uma faixa com os dias e, embaixo, o dia escolhido em blocos (um por coluna que vale no dia).
  function blocoCelular(chave: string, titulo: string, horario: string | undefined, conteudo: ReactNode) {
    return (
      <div key={chave} className="relative rounded-xl border border-line bg-surface px-3.5 py-3">
        <p className="mb-2 pr-12 text-[13px] font-semibold text-navy">
          {titulo}
          {horario && <span className="ml-1.5 font-normal text-ink-muted">{horario}</span>}
        </p>
        {conteudo}
      </div>
    );
  }

  function painelCelular(d: string) {
    if (domingoSemNada(d)) {
      return (
        <p className="rounded-xl border border-line bg-[repeating-linear-gradient(135deg,transparent_0_6px,var(--atlas-border)_6px_7px)] px-3.5 py-4 text-sm text-ink-muted">
          Domingo: sem escala
        </p>
      );
    }
    const blocos: ReactNode[] = [];
    const vale = (c: Coluna) => colunaAplicavel(c.tipo, d, feriadosSet);
    for (const c of colunasLocais) {
      if (vale(c) || itensDaCelula(c, d).length > 0) blocos.push(blocoCelular(c.id, c.rotulo, undefined, conteudoCelula(c, d, vale(c), true)));
    }
    // Sábado e feriado: a rotina escalada vem primeiro.
    const rotinas = colunasRotina.filter((c) => vale(c) || itensDaCelula(c, d).length > 0);
    if (!ehDiaUtil(d, feriadosSet)) {
      for (const c of rotinas) blocos.push(blocoCelular(c.id, "Rotina", c.tipo === "MORNING" ? "7h–13h" : "7h–19h", conteudoCelula(c, d, vale(c), true)));
    }
    if (vale(colunaNoturno) || itensDaCelula(colunaNoturno, d).length > 0) {
      blocos.push(blocoCelular(colunaNoturno.id, "Noturno", "19h–22h", conteudoCelula(colunaNoturno, d, vale(colunaNoturno), true)));
    }
    for (const f of FOLGAS) {
      blocos.push(
        blocoCelular(
          f.coluna,
          "Folga",
          f.horario,
          <CelulaEscala coluna={f.coluna} rotuloColuna={f.rotulo} data={d} itens={folgasDoDia(d, f.meio)} residentes={residentesLista} editavel={podeEditar} grande />,
        ),
      );
    }
    if (ehDiaUtil(d, feriadosSet)) {
      for (const c of rotinas) blocos.push(blocoCelular(c.id, "Rotina", c.tipo === "MORNING" ? "7h–13h" : "7h–19h", conteudoCelula(c, d, vale(c), true)));
    }
    return blocos;
  }

  function estadoDoDia(d: string): DiaFaixa["estado"] {
    const falta =
      podeEditar &&
      colunasLocais.some((c) => colunaAplicavel(c.tipo, d, feriadosSet) && coberturaDe(c) > itensDaCelula(c, d).length);
    if (falta) return "falta";
    const tem = colunas.some((c) => itensDaCelula(c, d).length > 0) || folgasDoDia(d, "MORNING").length + folgasDoDia(d, "AFTERNOON").length > 0;
    return tem ? "tem" : "vazio";
  }

  const diasCelular: DiaFaixa[] = dias.map((d) => ({
    dia: d,
    semana: SEMANA[diaDaSemanaNumero(d)],
    titulo: `${SEMANA_LONGA[diaDaSemanaNumero(d)]}, ${ddmm(d)}`,
    feriado: feriados.get(d),
    hoje: d === hoje,
    apagado: domingoSemNada(d),
    estado: estadoDoDia(d),
  }));
  const paineisCelular = Object.fromEntries(dias.map((d) => [d, painelCelular(d)]));
  const diaInicialCelular = dias.includes(hoje) ? hoje : (dias[0] ?? inicio);

  /** Célula de Noturno ou Rotina: hachurada quando o dia não vale e está vazia. */
  function plantao(c: Coluna, d: string) {
    const aplicavel = colunaAplicavel(c.tipo, d, feriadosSet);
    if (!aplicavel && itensDaCelula(c, d).length === 0) {
      return naoSeAplica(c.id, c.tipo === "NIGHT" ? "Não se aplica" : "Só sábado e feriado");
    }
    return celula(c, d, aplicavel);
  }

  function naoSeAplica(chave: string, texto: string, colSpan = 1, bordaEsquerda = true) {
    return (
      <td
        key={chave}
        colSpan={colSpan}
        className={`bg-[repeating-linear-gradient(135deg,transparent_0_6px,var(--atlas-border)_6px_7px)] px-3 py-2 text-[11px] text-ink-muted ${
          bordaEsquerda ? "border-l border-line" : ""
        }`}
      >
        {texto}
      </td>
    );
  }

  return (
    <>
      <CabecalhoPagina
        titulo="Escala do mês"
        descricao={coordenacao ? "Escala diária e plantões de cada dia." : "Escala publicada do mês."}
        acoes={
          <>
            {podeEditar && (
              <details className="relative">
                <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium text-navy hover:border-ink-muted/40 [&::-webkit-details-marker]:hidden">
                  <CircleHelp size={16} aria-hidden="true" />
                  Como escalar
                </summary>
                <div className="absolute right-0 z-30 mt-2 w-[min(26rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-4 text-sm leading-relaxed text-ink-secondary shadow-flutuante">
                  <p>
                    Em cada dia, clique em <strong className="text-navy">+ Adicionar</strong> na coluna desejada, escolha o
                    residente e confirme. Dá para colocar quantos residentes forem necessários em cada célula.
                  </p>
                  <p className="mt-2">
                    Em dia útil valem as colunas da escala diária e o Noturno (a rotina é de quem não está escalado); em
                    sábado e feriado, a Rotina (7h–13h ou 7h–19h) e o Noturno. Domingo não tem escala. O
                    que não se aplica fica hachurado. O número no canto da célula mostra quantos residentes estão escalados e
                    quantos são necessários.
                  </p>
                  <p className="mt-2">
                    {coordenacao
                      ? 'Etiquetas com borda tracejada são rascunho: só a coordenação vê até você clicar em "Publicar escala do mês".'
                      : "O que você alterar é publicado na hora, e o residente afetado recebe um aviso."}
                  </p>
                </div>
              </details>
            )}
            <a
              href={`/escalas/mes/pdf?mes=${mes}`}
              download
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-sm font-medium text-navy hover:border-ink-muted/40"
            >
              <FileDown size={16} aria-hidden="true" />
              Exportar PDF
            </a>
            {coordenacao && (
              <BotaoAcao
                acao={publicarMes.bind(null, mes)}
                rotulo="Publicar escala do mês"
                variante="primario"
                mostrarSucesso
                tituloConfirmacao="Publicar a escala do mês?"
                confirmacao="Residentes e preceptores passarão a ver tudo o que está em rascunho neste mês."
              />
            )}
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <NavegadorMes
          mes={mes}
          montarHref={(m) => hrefCom({ mes: m })}
        />
        <form method="get" className="flex items-center gap-2">
          <input type="hidden" name="mes" value={mes} />
          {compacta && <input type="hidden" name="densidade" value="compacta" />}
          {mostrarFdsVazio && <input type="hidden" name="fds" value="mostrar" />}
          <label htmlFor="f-res" className="sr-only">Ver só os dias de</label>
          <select
            id="f-res"
            name="residente"
            defaultValue={filtroResidente}
            className="rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
          >
            <option value="">Todos os residentes</option>
            {residentes.map((r) => (
              <option key={r.id} value={r.id}>{r.nome} ({r.ano})</option>
            ))}
          </select>
          <button type="submit" className="rounded-xl border border-line bg-surface px-3 py-2 text-sm font-medium text-navy hover:border-ink-muted/40">
            Filtrar
          </button>
        </form>
        <Segmentado
          rotulo="Densidade da tabela"
          exibicao="hidden md:inline-flex"
          opcoes={[
            { chave: "confortavel", href: hrefCom({ densidade: null }), rotulo: "Confortável", ativo: !compacta },
            { chave: "compacta", href: hrefCom({ densidade: "compacta" }), rotulo: "Compacta", ativo: compacta },
          ]}
        />
        <Link
          href={hrefCom({ fds: mostrarFdsVazio ? null : "mostrar" })}
          aria-pressed={!mostrarFdsVazio}
          className={`hidden items-center gap-2 rounded-xl border px-3 py-2 text-[13px] font-medium md:inline-flex ${
            mostrarFdsVazio ? "border-line bg-surface text-ink-secondary hover:border-ink-muted/40" : "border-petrol bg-active text-petrol-text"
          }`}
        >
          <span
            aria-hidden="true"
            className={`grid h-4 w-4 place-items-center rounded border text-[10px] ${mostrarFdsVazio ? "border-ink-muted/50" : "border-petrol bg-petrol text-white"}`}
          >
            {mostrarFdsVazio ? "" : "✓"}
          </span>
          Recolher fins de semana vazios
        </Link>
        {coordenacao && (
          <span className="ml-auto inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink-secondary">
            <span className={`h-2 w-2 rounded-full ${rascunhos > 0 ? "bg-gold" : "bg-success"}`} aria-hidden="true" />
            {rascunhos > 0 ? `${rascunhos} item(ns) em rascunho neste mês` : "Tudo publicado neste mês"}
            {historico[0] && (
              <span className="text-ink-muted">
                · publicado em{" "}
                {new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short" }).format(historico[0].publishedAt)}
              </span>
            )}
          </span>
        )}
      </div>

      {editor.liberado && editor.liberadoAte && (
        <p role="status" className="mb-4 rounded-xl border border-petrol/30 bg-active px-4 py-3 text-sm text-petrol-text">
          A coordenação liberou você para editar a escala diária, os plantões e as folgas até{" "}
          <strong>{isoParaBr(editor.liberadoAte)}</strong>. O que você alterar é publicado na hora, e o residente afetado
          recebe um aviso.
        </p>
      )}

      {podeEditar && (
        <div className="mb-4">
          <ListaAlertas
            alertas={alertas}
            residentes={nomes.residentes}
            locais={nomes.locais}
            extra={<LegendaAnos />}
          />
        </div>
      )}

      <div className="md:hidden">
        <EscalaCelular dias={diasCelular} inicial={diaInicialCelular} paineis={paineisCelular} />
      </div>

      <QuadroEscala>
        <table className="table-fixed border-separate border-spacing-0 text-left text-xs" style={{ width: LARGURA_DIA + larguraColuna * (totalColunas - 1) }}>
          <caption className="sr-only">Escala de {mes}</caption>
          <colgroup>
            <col style={{ width: LARGURA_DIA }} />
            {Array.from({ length: totalColunas - 1 }, (_, i) => (
              <col key={i} style={{ width: larguraColuna }} />
            ))}
          </colgroup>
          <thead className="text-ink-muted">
            <tr>
              <th scope="col" rowSpan={2} className={`${CAB} ${CAB_CANTO} top-0 align-top text-[11px] font-semibold uppercase tracking-wider`}>Dia</th>
              {colunas.map((c) => {
                // Folga e Rotina têm um cabeçalho sobre duas colunas cada; a Rotina 7h–19h não repete.
                if (c.tipo === "DAY") return null;
                if (c.tipo === "MORNING") {
                  return (
                    <Fragment key={c.id}>
                      <th scope="colgroup" colSpan={2} className={`${CAB} top-0 h-12 border-l text-[11px] font-semibold uppercase tracking-wider`}>
                        Folga
                      </th>
                      <th scope="colgroup" colSpan={2} className={`${CAB} top-0 h-12 border-l`}>
                        <span className="block text-[11px] font-semibold uppercase tracking-wider">Rotina</span>
                        <span className="block text-[11px] font-normal">sábado e feriado</span>
                      </th>
                    </Fragment>
                  );
                }
                const minimo = coberturaDe(c);
                const [nome, horario] =
                  c.tipo === "LOCAL" ? [c.rotulo, `dia útil${minimo > 0 ? ` · mín. ${minimo}` : ""}`] : ["Noturno", "19h–22h · menos domingo"];
                return (
                  <th key={c.id} scope="col" rowSpan={2} className={`${CAB} top-0 border-l align-top`}>
                    <span className="block truncate text-[11px] font-semibold uppercase tracking-wider" title={nome}>{nome}</span>
                    <span className="block text-[11px] font-normal">{horario}</span>
                  </th>
                );
              })}
            </tr>
            <tr>
              {["7h–13h", "13h–19h", "7h–13h", "7h–19h"].map((h, i) => (
                <th key={i} scope="col" className={`${CAB} top-12 border-l !pb-2 !pt-0 text-[11px] font-normal`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {dias.length === 0 && (
              <tr><td colSpan={totalColunas} className="px-3 py-6 text-center text-ink-muted">Nenhum dia encontrado.</td></tr>
            )}
            {dias.map((d, i) => {
              const util = ehDiaUtil(d, feriadosSet);
              const feriado = feriados.get(d);
              const ehHoje = d === hoje;
              const novaSemana = i === 0 || semanaDe(d) !== semanaDe(dias[i - 1]);
              // Em fim de semana e feriado, as colunas da escala diária viram uma faixa única, se estiverem vazias.
              const locaisVazios = colunasLocais.every((c) => !colunaAplicavel(c.tipo, d, feriadosSet) && itensDaCelula(c, d).length === 0);
              // Domingo sem nada escalado vira uma faixa única.
              const domingoVazio = domingoSemNada(d);
              // Fim de semana ou feriado sem nada: linha fina (a não ser que peçam para mostrar). Quem edita
              // precisa dos botões da rotina de sábado e feriado, então para ele só o domingo recolhe.
              const recolhido = !util && !mostrarFdsVazio && diaSemNada(d) && (!podeEditar || ehDomingo(d));
              const fundoDia = util ? "bg-surface" : "bg-bg";
              return (
                <Fragment key={d}>
                  {novaSemana && (
                    <tr>
                      <th colSpan={totalColunas} scope="colgroup" className="border-b border-line bg-bg px-3 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                        <span className="sticky left-3">{semanaDe(d)}</span>
                      </th>
                    </tr>
                  )}
                  <tr className={`align-top ${util ? "" : "bg-bg/60"} [&>*]:border-b [&>*]:border-line`}>
                    <th
                      scope="row"
                      className={`sticky left-0 z-10 px-3 text-left font-medium text-navy ${fundoDia} ${recolhido ? "py-1" : "py-2"} ${
                        ehHoje ? "shadow-[inset_3px_0_0_var(--atlas-petrol),1px_0_0_var(--atlas-border)]" : "shadow-[1px_0_0_var(--atlas-border)]"
                      }`}
                    >
                      {/* Leitores de tela ouvem a data completa; na tela, só o dia e a semana. */}
                      <span className="sr-only">{dataCurta(d)} </span>
                      <span aria-hidden="true" className={`${recolhido ? "text-sm" : "text-base"} font-semibold tabular-nums tracking-tight`}>{d.slice(8)}</span>
                      <span className="ml-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{SEMANA[diaDaSemanaNumero(d)]}</span>
                      {feriado && <span className="mt-1 block text-[11px] font-semibold leading-tight text-danger">{feriado}</span>}
                      {ehHoje && <span className="mt-1 block w-fit rounded bg-petrol px-1.5 text-[10px] font-bold text-white">Hoje</span>}
                    </th>
                    {recolhido ? (
                      <td colSpan={totalColunas - 1} className="border-l border-line px-3 py-1 text-[11px] text-ink-muted">
                        <span className="sticky left-28">
                          {domingoVazio ? "Domingo: sem escala" : `Sem escala (${feriado ? "feriado" : "fim de semana"})`}
                        </span>
                      </td>
                    ) : domingoVazio ? (
                      naoSeAplica("domingo", "Domingo: sem escala", totalColunas - 1)
                    ) : (
                      <>
                    {locaisVazios && colunasLocais.length > 0
                      ? naoSeAplica("locais", `Sem escala diária (${feriado ? "feriado" : "fim de semana"})`, colunasLocais.length)
                      : colunasLocais.map((c) => {
                          const aplicavel = colunaAplicavel(c.tipo, d, feriadosSet);
                          if (!aplicavel && itensDaCelula(c, d).length === 0) return naoSeAplica(c.id, "Não se aplica");
                          return celula(c, d, aplicavel);
                        })}
                    {plantao(colunaNoturno, d)}
                    {FOLGAS.map((f) => (
                      <td key={f.coluna} className="border-l border-line px-2.5 py-2">
                        <CelulaEscala
                          coluna={f.coluna}
                          rotuloColuna={f.rotulo}
                          data={d}
                          itens={folgasDoDia(d, f.meio)}
                          residentes={residentesLista}
                          editavel={podeEditar}
                          nomeInteiro={!compacta}
                        />
                      </td>
                    ))}
                    {colunasRotina.map((c) => plantao(c, d))}
                      </>
                    )}
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </QuadroEscala>

      {podeEditar && (
        <div className="mt-6 grid gap-6 xl:grid-cols-2">
          <Cartao titulo="Escalar o mesmo residente em vários dias">
            <FormularioPeriodoEscala
              colunas={[
                ...colunas.map((c) => ({ id: c.id, rotulo: c.rotulo })),
                { id: "FOLGA", rotulo: "Folga (dia inteiro)" },
                { id: "FOLGA_MANHA", rotulo: "Folga 7h–13h" },
                { id: "FOLGA_TARDE", rotulo: "Folga 13h–19h" },
              ]}
              residentes={residentesLista}
              dataInicial={inicio}
            />
          </Cartao>
          {coordenacao && (
            <Cartao titulo="Histórico de publicações">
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
          )}
        </div>
      )}
    </>
  );
}
