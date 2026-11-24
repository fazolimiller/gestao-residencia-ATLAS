"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Plus, TriangleAlert } from "lucide-react";
import { DialogoConfirmacao } from "@/components/ui/dialogo-confirmacao";
import { excluirPeriodo, salvarPeriodo } from "@/server/escala-acoes";
import { dataCurta } from "@/lib/escala/descricao";
import { fimPadrao, proximaDataLivre } from "@/lib/escala/regras";

export type ResidenteQuadro = { id: string; nome: string; ano: "ME1" | "ME2" | "ME3" };
export type ServicoQuadro = { id: string; nome: string; tipo: "INTERNAL" | "EXTERNAL" };
export type PeriodoQuadro = {
  id: string;
  residenteId: string;
  tipo: "STAGE" | "VACATION";
  servicoId: string | null;
  servicoNome: string | null;
  servicoTipo: "INTERNAL" | "EXTERNAL" | null;
  inicio: string;
  fim: string;
};

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const FERIAS = "FERIAS";

function limitesMes(ano: number, mes: number) {
  const ultimo = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  const mm = String(mes + 1).padStart(2, "0");
  return { ini: `${ano}-${mm}-01`, fim: `${ano}-${mm}-${String(ultimo).padStart(2, "0")}` };
}

function estiloChip(p: PeriodoQuadro) {
  if (p.tipo === "VACATION") return "bg-success/10 text-success";
  return p.servicoTipo === "EXTERNAL" ? "bg-navy/10 text-navy" : "bg-active text-petrol-text";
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
}: {
  ano: number;
  residentes: ResidenteQuadro[];
  periodos: PeriodoQuadro[];
  servicos: ServicoQuadro[];
  conflitos: string[];
  editavel: boolean;
}) {
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [erro, setErro] = useState<string | undefined>();
  const [excluindo, setExcluindo] = useState(false);
  const [mensagem, setMensagem] = useState<{ ok?: string; aviso?: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  const dialogoRef = useRef<HTMLDialogElement>(null);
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

  /** Atalho da linha: começa logo depois do último período do residente (ou no 1º de janeiro). */
  function proximo(residenteId: string) {
    const ultimo = periodosDe(residenteId).reduce((m, p) => (p.fim > m ? p.fim : m), "");
    novo(residenteId, ultimo ? ultimo : `${ano}-01-01`);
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
  const grupos = (["ME1", "ME2", "ME3"] as const).map((a) => ({
    ano: a,
    residentes: residentes.filter((r) => r.ano === a),
  }));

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

  return (
    <>
      <div aria-live="polite" className="mb-3 min-h-5">
        {mensagem?.ok && <p className="text-sm text-success">{mensagem.ok}</p>}
        {mensagem?.aviso && (
          <p role="alert" className="mt-1 text-sm font-medium text-warning">
            {mensagem.aviso}
          </p>
        )}
      </div>

      <div className="relative overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
        <table className="w-full min-w-[1040px] border-collapse text-left text-xs">
          <caption className="sr-only">Quadro de rodízio de {ano}</caption>
          <thead className="border-b border-line text-ink-secondary">
            <tr>
              <th scope="col" className="sticky left-0 z-10 w-48 bg-surface px-3 py-2.5 font-medium">Residente</th>
              {MESES.map((m) => (
                <th key={m} scope="col" className="px-2 py-2.5 text-center font-medium capitalize">{m}</th>
              ))}
            </tr>
          </thead>
          {grupos.map((g) => (
            <tbody key={g.ano}>
              <tr className="bg-bg">
                <th colSpan={13} scope="colgroup" className="sticky left-0 px-3 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-secondary">
                  {g.ano} · {g.residentes.length} residente{g.residentes.length === 1 ? "" : "s"}
                </th>
              </tr>
              {g.residentes.map((r) => (
                <tr key={r.id} className="group/linha border-b border-line last:border-0">
                  <th scope="row" className="sticky left-0 z-10 bg-surface px-3 py-2 text-left font-medium text-navy">
                    <span className="flex items-center justify-between gap-1">
                      <span className="truncate">{r.nome}</span>
                      {editavel && (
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
                  {MESES.map((_, mes) => {
                    const { ini, fim } = limitesMes(ano, mes);
                    const doMes = periodosDe(r.id).filter((p) => p.inicio <= fim && p.fim >= ini);
                    return (
                      <td key={mes} className="group/celula px-1 py-1.5 align-top">
                        <div className="flex flex-col gap-1">
                          {doMes.map((p) => {
                            const rotulo = p.tipo === "VACATION" ? "Férias" : (p.servicoNome ?? "Estágio");
                            const emConflito = conflitosSet.has(p.id);
                            const classes = `flex w-full items-center gap-1 truncate rounded px-1.5 py-1 text-left ${estiloChip(p)} ${
                              emConflito ? "ring-1 ring-warning" : ""
                            }`;
                            const titulo = `${rotulo}: ${dataCurta(p.inicio)} a ${dataCurta(p.fim)}${emConflito ? " (sobreposto)" : ""}`;
                            return editavel ? (
                              <button
                                key={p.id}
                                type="button"
                                title={titulo}
                                onClick={() => editar(p)}
                                aria-label={`Editar ${titulo} de ${r.nome}`}
                                className={`${classes} hover:brightness-95`}
                              >
                                {emConflito && <TriangleAlert size={11} className="shrink-0 text-warning" aria-hidden="true" />}
                                <span className="truncate">{rotulo}</span>
                              </button>
                            ) : (
                              <span key={p.id} title={titulo} className={classes}>
                                {emConflito && <TriangleAlert size={11} className="shrink-0 text-warning" aria-hidden="true" />}
                                <span className="truncate">{rotulo}</span>
                              </span>
                            );
                          })}
                          {editavel && (
                            <button
                              type="button"
                              onClick={() => novo(r.id, ini)}
                              aria-label={`Adicionar estágio ou férias para ${r.nome} em ${MESES[mes]} de ${ano}`}
                              className="flex w-full items-center justify-center rounded border border-dashed border-transparent py-0.5 text-ink-muted opacity-0 hover:border-petrol hover:text-petrol-text focus-visible:opacity-100 group-hover/celula:opacity-100"
                            >
                              <Plus size={12} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>

      <details className="mt-4 rounded-lg border border-line bg-surface">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-navy">
          Resumo: quantos residentes em cada serviço por mês
        </summary>
        <div className="relative overflow-x-auto px-4 pb-4">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="text-ink-secondary">
              <tr>
                <th scope="col" className="py-2 pr-3 font-medium">Serviço</th>
                {MESES.map((m) => (
                  <th key={m} scope="col" className="px-2 py-2 text-center font-medium capitalize">{m}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {resumo.map(({ servico, porMes }) => (
                <tr key={servico.id} className="border-t border-line">
                  <th scope="row" className="py-1.5 pr-3 text-left font-medium text-navy">{servico.nome}</th>
                  {porMes.map((n, i) => (
                    <td key={i} className={`px-2 py-1.5 text-center ${n === 0 ? "text-ink-muted" : "font-medium text-ink"}`}>{n}</td>
                  ))}
                </tr>
              ))}
              <tr className="border-t border-line">
                <th scope="row" className="py-1.5 pr-3 text-left font-medium text-success">Férias</th>
                {feriasPorMes.map((n, i) => (
                  <td key={i} className={`px-2 py-1.5 text-center ${n === 0 ? "text-ink-muted" : "font-medium text-ink"}`}>{n}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </details>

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
                <input
                  id="rodizio-inicio"
                  type="date"
                  value={edicao.inicio}
                  onChange={(e) =>
                    setEdicao({
                      ...edicao,
                      inicio: e.target.value,
                      fim: edicao.fimManual || !e.target.value ? edicao.fim : fimPadrao(e.target.value),
                    })
                  }
                  className="mt-1 block w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="rodizio-fim" className="block text-sm font-medium text-navy">Término</label>
                <input
                  id="rodizio-fim"
                  type="date"
                  value={edicao.fim}
                  onChange={(e) => setEdicao({ ...edicao, fim: e.target.value, fimManual: true })}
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
