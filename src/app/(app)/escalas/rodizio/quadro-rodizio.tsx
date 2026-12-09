"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Plus, TriangleAlert } from "lucide-react";
import { DialogoConfirmacao } from "@/components/ui/dialogo-confirmacao";
import { excluirPeriodo, salvarPeriodo } from "@/server/escala-acoes";
import { dataCurta } from "@/lib/escala/descricao";
import { fimPadrao, proximaDataLivre } from "@/lib/escala/regras";
import { CampoData } from "@/components/ui/campo-data";
import { EtiquetaAno } from "@/components/escala/etiqueta-ano";
import { CORES_SERVICO, corDoServico, type CorServico } from "@/lib/escala/cores";
import { rotuloQueCabe } from "@/lib/escala/rotulo-barra";

/** Mede a largura de um texto em px (antes de medir de verdade no navegador, uma estimativa). */
type Medidor = (texto: string, tamanho: number) => number;
const MEDIDOR_ESTIMADO: Medidor = (t, tamanho) => t.length * tamanho * 0.58;

export type ResidenteQuadro = {
  id: string;
  nome: string;
  /** O ano do residente no ciclo do quadro (não o de hoje). */
  ano: "R1" | "R2" | "R3" | "E";
  /** Matriz de escala: vaga de um R1 que ainda não tem nome. */
  matriz?: boolean;
  /** Egressos aparecem só para consulta. */
  editavel?: boolean;
};
export type ServicoQuadro = { id: string; nome: string; tipo: "INTERNAL" | "EXTERNAL" };
export type PeriodoQuadro = {
  id: string;
  residenteId: string;
  tipo: "STAGE" | "VACATION";
  servicoId: string | null;
  servicoNome: string | null;
  servicoTipo: "INTERNAL" | "EXTERNAL" | null;
  /** Cor do serviço no quadro (já com o padrão do tipo aplicado). */
  servicoCor: CorServico | null;
  inicio: string;
  fim: string;
};

/** Meses do ano da residência, que vira em 01/03: de março a fevereiro. */
const MESES = ["mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez", "jan", "fev"];
const FERIAS = "FERIAS";

/** Ano e mês (0 = janeiro) da coluna `i` do quadro do ciclo `ciclo`. */
function mesDaColuna(ciclo: number, i: number) {
  return { ano: ciclo + (i >= 10 ? 1 : 0), mes: (i + 2) % 12 };
}

function limitesMes(ciclo: number, i: number) {
  const { ano, mes } = mesDaColuna(ciclo, i);
  const ultimo = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  const mm = String(mes + 1).padStart(2, "0");
  return { ini: `${ano}-${mm}-01`, fim: `${ano}-${mm}-${String(ultimo).padStart(2, "0")}` };
}

const DIA_MS = 86_400_000;

function estiloBarra(p: PeriodoQuadro) {
  if (p.tipo === "VACATION") return "bg-gold/20 text-navy shadow-[inset_3px_0_0_var(--atlas-gold)]";
  return CORES_SERVICO[p.servicoCor ?? corDoServico(null, p.servicoTipo ?? "INTERNAL")].classe;
}

/** Põe períodos que se sobrepõem em faixas diferentes da mesma linha, para nenhum esconder o outro. */
function distribuirEmFaixas(lista: PeriodoQuadro[]) {
  const fimDaFaixa: string[] = [];
  return [...lista]
    .sort((a, b) => a.inicio.localeCompare(b.inicio))
    .map((periodo) => {
      let faixa = fimDaFaixa.findIndex((fim) => fim < periodo.inicio);
      if (faixa === -1) faixa = fimDaFaixa.length;
      fimDaFaixa[faixa] = periodo.fim;
      return { periodo, faixa };
    });
}

type Edicao = {
  id?: string;
  residenteId: string;
  /** Id do serviço, ou "FERIAS". Vazio = ainda não escolhido. */
  escolha: string;
  inicio: string;
  fim: string;
  fimManual: boolean;
};

export function QuadroRodizio({
  ano,
  residentes,
  periodos,
  servicos,
  conflitos,
  editavel,
  hoje,
}: {
  ano: number;
  residentes: ResidenteQuadro[];
  periodos: PeriodoQuadro[];
  servicos: ServicoQuadro[];
  conflitos: string[];
  editavel: boolean;
  /** Hoje (aaaa-mm-dd) no fuso da residência, para a linha vertical do dia. */
  hoje: string;
}) {
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [erro, setErro] = useState<string | undefined>();
  const [excluindo, setExcluindo] = useState(false);
  const [mensagem, setMensagem] = useState<{ ok?: string; aviso?: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  const dialogoRef = useRef<HTMLDialogElement>(null);
  // Largura real da trilha dos meses e medidor de texto, para escolher nome inteiro ou sigla nas barras.
  const trilhaRef = useRef<HTMLTableCellElement>(null);
  const [larguraTrilha, setLarguraTrilha] = useState(908);
  const [medir, setMedir] = useState<Medidor>(() => MEDIDOR_ESTIMADO);
  useEffect(() => {
    const el = trilhaRef.current;
    if (!el) return;
    const observador = new ResizeObserver(([e]) => setLarguraTrilha(e.contentRect.width));
    observador.observe(el);
    const ctx = document.createElement("canvas").getContext("2d");
    if (ctx) {
      const familia = getComputedStyle(el).fontFamily;
      const real: Medidor = (t, tamanho) => {
        ctx.font = `500 ${tamanho}px ${familia}`;
        return ctx.measureText(t).width;
      };
      setMedir(() => real);
      // A fonte Inter pode chegar depois: mede de novo quando ela carregar.
      document.fonts?.ready.then(() => setMedir(() => (t: string, tamanho: number) => real(t, tamanho)));
    }
    return () => observador.disconnect();
  }, []);
  const conflitosSet = new Set(conflitos);

  useEffect(() => {
    const d = dialogoRef.current;
    if (!d) return;
    if (edicao && !d.open) d.showModal();
    if (!edicao && d.open) d.close();
  }, [edicao]);

  function periodosDe(residenteId: string) {
    return periodos.filter((p) => p.residenteId === residenteId);
  }

  /** Abre o editor para um novo período, já com o início no primeiro dia livre a partir de `aPartirDe`. */
  function novo(residenteId: string, aPartirDe: string) {
    const inicio = proximaDataLivre(periodosDe(residenteId), aPartirDe);
    setErro(undefined);
    setMensagem(null);
    setEdicao({ residenteId, escolha: "", inicio, fim: fimPadrao(inicio), fimManual: false });
  }

  /** Atalho da linha: começa logo depois do último período do residente (ou em 1º de março). */
  function proximo(residenteId: string) {
    const ultimo = periodosDe(residenteId).reduce((m, p) => (p.fim > m ? p.fim : m), "");
    novo(residenteId, ultimo ? ultimo : `${ano}-03-01`);
  }

  function editar(p: PeriodoQuadro) {
    setErro(undefined);
    setMensagem(null);
    setEdicao({
      id: p.id,
      residenteId: p.residenteId,
      escolha: p.tipo === "VACATION" ? FERIAS : (p.servicoId ?? ""),
      inicio: p.inicio,
      fim: p.fim,
      fimManual: true,
    });
  }

  function salvar() {
    if (!edicao) return;
    if (!edicao.escolha) {
      setErro("Escolha o estágio ou as férias.");
      return;
    }
    iniciar(async () => {
      const ehFerias = edicao.escolha === FERIAS;
      const r = await salvarPeriodo({
        id: edicao.id,
        residenteId: edicao.residenteId,
        tipo: ehFerias ? "VACATION" : "STAGE",
        servicoId: ehFerias ? undefined : edicao.escolha,
        inicio: edicao.inicio,
        fim: edicao.fim || undefined,
      });
      if (r.erro) {
        setErro(r.erro);
        return;
      }
      setMensagem({ ok: r.ok, aviso: r.aviso });
      setEdicao(null);
    });
  }

  function excluir() {
    if (!edicao?.id) return;
    iniciar(async () => {
      const r = await excluirPeriodo(edicao.id!);
      if (r.erro) {
        setErro(r.erro);
        setExcluindo(false);
        return;
      }
      setMensagem({ ok: r.ok });
      setExcluindo(false);
      setEdicao(null);
    });
  }

  const nomeResidente = residentes.find((r) => r.id === edicao?.residenteId)?.nome ?? "";
  // Externos por último, e o grupo só aparece se houver algum.
  const grupos = (["R1", "R2", "R3", "E"] as const)
    .map((a) => ({ ano: a, residentes: residentes.filter((r) => r.ano === a) }))
    .filter((g) => g.ano !== "E" || g.residentes.length > 0);

  // Escala horizontal: cada dia do ciclo (01/03 a 28 ou 29/02) é uma fração da largura da trilha.
  const inicioAno = Date.UTC(ano, 2, 1);
  const diasNoAno = (Date.UTC(ano + 1, 2, 1) - inicioAno) / DIA_MS;
  const posicao = (iso: string) => {
    const d = (Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - inicioAno) / DIA_MS;
    return Math.min(Math.max(d, 0), diasNoAno);
  };
  const pct = (dias: number) => `${(dias / diasNoAno) * 100}%`;
  const hojeNoAno = hoje >= `${ano}-03-01` && hoje < `${ano + 1}-03-01` ? posicao(hoje) : null;
  const mesAtual = hojeNoAno !== null ? (Number(hoje.slice(5, 7)) + 9) % 12 : -1;
  const rotuloCiclo = `${ano}/${String(ano + 1).slice(2)}`;
  const gradeMeses = {
    backgroundImage: "linear-gradient(to right, var(--atlas-border) 1px, transparent 1px)",
    backgroundSize: `${100 / 12}% 100%`,
  };

  // Resumo: quantos residentes em cada serviço por mês.
  const resumo = servicos.map((s) => ({
    servico: s,
    porMes: MESES.map((_, mes) => {
      const { ini, fim } = limitesMes(ano, mes);
      return new Set(
        periodos.filter((p) => p.servicoId === s.id && p.inicio <= fim && p.fim >= ini).map((p) => p.residenteId),
      ).size;
    }),
  }));
  const feriasPorMes = MESES.map((_, mes) => {
    const { ini, fim } = limitesMes(ano, mes);
    return new Set(periodos.filter((p) => p.tipo === "VACATION" && p.inicio <= fim && p.fim >= ini).map((p) => p.residenteId)).size;
  });
  const maiorResumo = Math.max(1, ...resumo.flatMap((r) => r.porMes));

  return (
    <>
      <div aria-live="polite">
        {mensagem?.ok && <p className="mb-3 text-sm text-success">{mensagem.ok}</p>}
        {mensagem?.aviso && (
          <p role="alert" className="mb-3 text-sm font-medium text-warning">
            {mensagem.aviso}
          </p>
        )}
      </div>

      <div className="relative overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
        <table className="w-full min-w-[1100px] table-fixed border-collapse text-left text-xs">
          <caption className="sr-only">Quadro de rodízio de {rotuloCiclo} (março a fevereiro)</caption>
          <colgroup>
            <col className="w-48" />
            <col />
          </colgroup>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="sticky left-0 z-20 bg-surface px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Residente
              </th>
              <th scope="col" ref={trilhaRef} className="p-0">
                <div className="grid grid-cols-12">
                  {MESES.map((m, i) => (
                    <span
                      key={m}
                      className={`border-l border-line px-2 py-2.5 text-[11px] font-semibold uppercase tracking-wider ${
                        i === mesAtual ? "text-petrol-text" : "text-ink-muted"
                      }`}
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </th>
            </tr>
          </thead>
          {grupos.map((g) => (
            <tbody key={g.ano}>
              <tr className="border-b border-line bg-bg">
                <th colSpan={2} scope="colgroup" className="sticky left-0 px-4 py-1.5 text-left">
                  <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                    <EtiquetaAno ano={g.ano} />
                    {g.residentes.length} residente{g.residentes.length === 1 ? "" : "s"}
                    {g.residentes.some((r) => r.matriz) && (
                      <span className="font-normal normal-case tracking-normal text-ink-muted">
                        · {g.residentes.filter((r) => r.matriz).length === 1 ? "1 matriz" : `${g.residentes.filter((r) => r.matriz).length} matrizes`} sem nome
                      </span>
                    )}
                  </span>
                </th>
              </tr>
              {g.residentes.map((r) => {
                const faixas = distribuirEmFaixas(periodosDe(r.id));
                const editavelLinha = editavel && r.editavel !== false;
                const nFaixas = Math.max(1, ...faixas.map((f) => f.faixa + 1));
                const alturaFaixa = nFaixas === 1 ? 30 : 20;
                return (
                  <tr key={r.id} className="border-b border-line last:border-0">
                    <th scope="row" className="sticky left-0 z-10 border-r border-line bg-surface px-4 py-0 text-left text-[13px] font-medium text-navy">
                      <span className="flex items-center justify-between gap-2">
                        <span className={`truncate ${r.matriz ? "italic text-ink-secondary" : ""}`} title={r.matriz ? "Matriz: vaga de R1 ainda sem nome" : undefined}>
                          {r.nome}
                        </span>
                        {editavelLinha && (
                          <button
                            type="button"
                            onClick={() => proximo(r.id)}
                            aria-label={`Adicionar estágio ou férias para ${r.nome}`}
                            title="Adicionar o próximo estágio (começa logo depois do último)"
                            className="shrink-0 rounded-lg border border-line p-1 text-ink-muted hover:border-petrol hover:text-petrol-text"
                          >
                            <Plus size={14} aria-hidden="true" />
                          </button>
                        )}
                      </span>
                    </th>
                    <td className="relative p-0" style={{ ...gradeMeses, height: nFaixas * (alturaFaixa + 4) + 10 }}>
                      {editavelLinha && (
                        <div className="absolute inset-0 grid grid-cols-12">
                          {MESES.map((m, mes) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => novo(r.id, limitesMes(ano, mes).ini)}
                              aria-label={`Adicionar estágio ou férias para ${r.nome} em ${m} de ${mesDaColuna(ano, mes).ano}`}
                              className="group/mes flex items-end justify-center pb-0.5 focus-visible:outline-offset-[-2px]"
                            >
                              <Plus
                                size={11}
                                aria-hidden="true"
                                className="text-ink-muted opacity-0 group-hover/mes:opacity-100 group-focus-visible/mes:opacity-100"
                              />
                            </button>
                          ))}
                        </div>
                      )}
                      {faixas.map(({ periodo: p, faixa }) => {
                        const rotulo = p.tipo === "VACATION" ? "Férias" : (p.servicoNome ?? "Estágio");
                        const emConflito = conflitosSet.has(p.id);
                        const ini = posicao(p.inicio);
                        const largura = posicao(p.fim) + 1 - ini;
                        const titulo = `${rotulo}: ${dataCurta(p.inicio)} a ${dataCurta(p.fim)}${
                          p.servicoTipo === "EXTERNAL" ? " (externo)" : ""
                        }${emConflito ? " (sobreposto)" : ""}`;
                        const estilo = {
                          left: `calc(${pct(ini)} + 1px)`,
                          width: `calc(${pct(largura)} - 2px)`,
                          top: 5 + faixa * (alturaFaixa + 4),
                          height: alturaFaixa,
                        };
                        // Nome inteiro se couber; senão a sigla ("Fér", "HCN"); nunca "F…". Nome e datas no balão.
                        const tamanho = nFaixas > 1 ? 10.5 : 11;
                        const larguraPx = (largura / diasNoAno) * larguraTrilha - 2;
                        const texto = rotuloQueCabe(rotulo, larguraPx - 12 - (emConflito ? 15 : 0), (t) => medir(t, tamanho));
                        const sigla = texto !== "" && texto !== rotulo;
                        const classes = `absolute z-[1] flex items-center gap-1 overflow-hidden whitespace-nowrap rounded-md px-1.5 text-left ${
                          nFaixas > 1 ? "text-[10.5px]" : "text-[11px]"
                        } ${sigla ? "justify-center font-semibold" : "font-medium"} ${estiloBarra(p)} ${emConflito ? "ring-2 ring-inset ring-danger" : ""}`;
                        const conteudo = (
                          <>
                            {emConflito && <TriangleAlert size={11} className="shrink-0 text-danger" aria-hidden="true" />}
                            <span aria-hidden="true" className="overflow-hidden">{texto}</span>
                            <span className="sr-only">{rotulo}</span>
                          </>
                        );
                        return editavelLinha ? (
                          <button
                            key={p.id}
                            type="button"
                            title={titulo}
                            onClick={() => editar(p)}
                            aria-label={`Editar ${titulo} de ${r.nome}`}
                            className={`${classes} hover:brightness-95`}
                            style={estilo}
                          >
                            {conteudo}
                          </button>
                        ) : (
                          <span key={p.id} title={titulo} className={classes} style={estilo}>
                            {conteudo}
                          </span>
                        );
                      })}
                      {hojeNoAno !== null && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-0 z-[2] w-0.5 bg-danger"
                          style={{ left: pct(hojeNoAno) }}
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>
      {editavel && (
        <p className="mt-2 text-xs text-ink-muted">
          Passe o mouse numa barra para ver as datas e clique para editar. Para adicionar, clique num espaço vazio do mês ou
          no + ao lado do nome.
        </p>
      )}

      <section className="mt-6 rounded-2xl border border-line bg-surface shadow-card">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-4">
          <h2 className="text-sm font-semibold text-navy">Cobertura por serviço</h2>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Residentes por mês</span>
        </div>
        <div className="relative overflow-x-auto px-3 pb-4 pt-2">
          <table className="w-full min-w-[900px] table-fixed border-separate border-spacing-[3px] text-left text-xs">
            <caption className="sr-only">Quantos residentes em cada serviço por mês em {rotuloCiclo}</caption>
            <colgroup>
              <col className="w-44" />
            </colgroup>
            <thead className="text-ink-muted">
              <tr>
                <th scope="col" className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider">Serviço</th>
                {MESES.map((m) => (
                  <th key={m} scope="col" className="py-1.5 text-center text-[11px] font-semibold uppercase tracking-wider">{m}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {resumo.map(({ servico, porMes }) => (
                <tr key={servico.id}>
                  <th scope="row" className="truncate px-2 py-1.5 text-left text-[13px] font-medium text-navy">
                    {servico.nome}
                    {servico.tipo === "EXTERNAL" && <span className="ml-1.5 text-[10px] font-normal text-ink-muted">externo</span>}
                  </th>
                  {porMes.map((n, i) => (
                    <td
                      key={i}
                      className={`rounded-md py-1.5 text-center font-semibold tabular-nums ${
                        n === 0 ? "bg-danger/5 text-danger" : "text-navy"
                      }`}
                      style={n === 0 ? undefined : { backgroundColor: `rgb(40 124 137 / ${0.1 + (n / maiorResumo) * 0.45})` }}
                    >
                      {n}
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <th scope="row" className="px-2 py-1.5 text-left text-[13px] font-medium text-navy">Férias</th>
                {feriasPorMes.map((n, i) => (
                  <td
                    key={i}
                    className={`rounded-md py-1.5 text-center font-semibold tabular-nums ${n === 0 ? "text-ink-muted" : "bg-gold/25 text-navy"}`}
                  >
                    {n}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Editor de período (novo ou existente) */}
      <dialog
        ref={dialogoRef}
        onClose={() => {
          setEdicao(null);
          setExcluindo(false);
        }}
        aria-labelledby="rodizio-titulo"
        className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-lg border border-line bg-surface p-6 text-ink shadow-lg backdrop:bg-navy/40"
      >
        {edicao && (
          <>
            <h2 id="rodizio-titulo" className="text-lg font-semibold text-navy">
              {edicao.id ? "Editar estágio ou férias" : "Novo estágio ou férias"}
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">{nomeResidente}</p>

            <fieldset className="mt-4">
              <legend className="text-sm font-medium text-navy">O que o residente fará</legend>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[...servicos.map((s) => ({ id: s.id, nome: s.nome, tipo: s.tipo as string })), { id: FERIAS, nome: "Férias", tipo: "FERIAS" }].map((o) => {
                  const marcado = edicao.escolha === o.id;
                  return (
                    <label
                      key={o.id}
                      className={`flex cursor-pointer items-center justify-center rounded-lg border px-2 py-2 text-center text-sm font-medium has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-turquoise ${
                        marcado ? "border-navy bg-navy text-white" : "border-line text-ink-secondary hover:bg-bg"
                      }`}
                    >
                      <input
                        type="radio"
                        name="escolha-periodo"
                        value={o.id}
                        checked={marcado}
                        onChange={() => setEdicao({ ...edicao, escolha: o.id })}
                        className="sr-only"
                      />
                      {o.nome}
                      {o.tipo === "EXTERNAL" && <span className="ml-1 text-[10px] font-normal opacity-80">(ext.)</span>}
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="rodizio-inicio" className="block text-sm font-medium text-navy">Início</label>
                <CampoData
                  id="rodizio-inicio"
                  value={edicao.inicio}
                  onChange={(iso) =>
                    setEdicao({
                      ...edicao,
                      inicio: iso,
                      fim: edicao.fimManual || !iso ? edicao.fim : fimPadrao(iso),
                    })
                  }
                  className="mt-1 block w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="rodizio-fim" className="block text-sm font-medium text-navy">Término</label>
                <CampoData
                  id="rodizio-fim"
                  value={edicao.fim}
                  onChange={(iso) => setEdicao({ ...edicao, fim: iso, fimManual: true })}
                  className="mt-1 block w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm"
                />
              </div>
            </div>
            <p className="mt-1 text-xs text-ink-muted">O término já vem 30 dias depois do início; mude só se for diferente.</p>

            {erro && (
              <p role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
                {erro}
              </p>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
              <div>
                {edicao.id && (
                  <button
                    type="button"
                    disabled={pendente}
                    onClick={() => setExcluindo(true)}
                    className="rounded-lg border border-danger/40 px-4 py-2 text-sm font-medium text-danger hover:bg-danger/5 disabled:opacity-60"
                  >
                    Excluir
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={pendente}
                  onClick={() => setEdicao(null)}
                  className="rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink-secondary hover:bg-bg disabled:opacity-60"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={pendente}
                  onClick={salvar}
                  className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-60"
                >
                  {pendente ? "Salvando..." : "Salvar"}
                </button>
              </div>
            </div>
          </>
        )}
      </dialog>

      <DialogoConfirmacao
        aberto={excluindo}
        titulo="Excluir do rodízio?"
        mensagem={`O período de ${nomeResidente} será removido do quadro. Essa ação não pode ser desfeita.`}
        confirmarRotulo="Excluir"
        perigo
        pendente={pendente}
        aoConfirmar={excluir}
        aoCancelar={() => setExcluindo(false)}
      />
    </>
  );
}
