"use client";

import { useMemo, useState, useTransition } from "react";
import { Minus, Plus } from "lucide-react";
import { salvarRegrasFolga } from "@/server/escala-acoes";
import { EtiquetaAno } from "@/components/escala/etiqueta-ano";
import { descreverRegra, diaDaSemanaNumero, folgasPlanejadas, somarDias, type RegraFolga } from "@/lib/escala/regras";

type Ano = "R1" | "R2" | "R3";
type TipoDia = RegraFolga["tipoDia"];

export type CelulaRegra = { ano: Ano; tipoDia: TipoDia; dias: number; ativa: boolean; exemplo: boolean };

const ANOS: Ano[] = ["R1", "R2", "R3"];
const LINHAS: { tipo: TipoDia; rotulo: string; ajuda: string }[] = [
  { tipo: "SATURDAY", rotulo: "Plantão no sábado", ajuda: "Diurno ou noturno" },
  { tipo: "SUNDAY", rotulo: "Plantão no domingo", ajuda: "Diurno ou noturno" },
  { tipo: "HOLIDAY", rotulo: "Plantão em feriado", ajuda: "Conta a partir do feriado" },
  { tipo: "NIGHT_SHIFT", rotulo: "Plantão noturno", ajuda: "19h às 22h, qualquer dia" },
];
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const SEMANA_LONGA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

/** Plantões de exemplo do simulador, a partir do próximo sábado (o feriado é fictício, numa quinta). */
const CENARIOS = [
  { id: "sab-d", rotulo: "Diurno de sábado", desloc: 0, tipo: "DAY", feriado: false },
  { id: "sab-n", rotulo: "Noturno de sábado", desloc: 0, tipo: "NIGHT", feriado: false },
  { id: "dom-d", rotulo: "Diurno de domingo", desloc: 1, tipo: "DAY", feriado: false },
  { id: "qua-n", rotulo: "Noturno de quarta", desloc: 4, tipo: "NIGHT", feriado: false },
  { id: "fer-d", rotulo: "Diurno em feriado (quinta)", desloc: 5, tipo: "DAY", feriado: true },
] as const;

/**
 * Matriz de regras (tipo de plantão x ano) com contadores e a tradução do dia da folga, e um
 * simulador que usa a MESMA regra do sistema (`folgasPlanejadas`) com os valores da tela.
 * `lateral` recebe os cartões do servidor (recálculo e histórico), abaixo do simulador.
 */
export function EditorRegras({
  iniciais,
  hoje,
  lateral,
}: {
  iniciais: CelulaRegra[];
  hoje: string;
  lateral?: React.ReactNode;
}) {
  const chave = (a: Ano, t: TipoDia) => `${a}|${t}`;
  const originais = useMemo(
    () => Object.fromEntries(iniciais.map((c) => [chave(c.ano, c.tipoDia), c.ativa ? c.dias : 0])) as Record<string, number>,
    [iniciais],
  );
  const exemplos = new Set(iniciais.filter((c) => c.exemplo).map((c) => chave(c.ano, c.tipoDia)));
  const [valores, setValores] = useState<Record<string, number>>(originais);
  const [mensagem, setMensagem] = useState<{ erro?: string; ok?: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  const [simAno, setSimAno] = useState<Ano>("R1");
  const [simCenario, setSimCenario] = useState<(typeof CENARIOS)[number]["id"]>("sab-d");

  const valor = (k: string) => valores[k] ?? 0;
  const alteradas = ANOS.flatMap((ano) => LINHAS.map((l) => ({ ano, tipoDia: l.tipo, k: chave(ano, l.tipo) }))).filter(
    (x) => valor(x.k) !== (originais[x.k] ?? 0),
  );

  function mudar(k: string, delta: number) {
    setMensagem(null);
    setValores((v) => ({ ...v, [k]: Math.min(7, Math.max(0, (v[k] ?? 0) + delta)) }));
  }

  function salvar() {
    iniciar(async () => {
      const r = await salvarRegrasFolga(alteradas.map((x) => ({ ano: x.ano, tipoDia: x.tipoDia, dias: valor(x.k) })));
      setMensagem(r.erro ? { erro: r.erro } : { ok: r.ok });
    });
  }

  // Simulador: semana em volta do plantão escolhido.
  const proximoSabado = somarDias(hoje, ((6 - diaDaSemanaNumero(hoje) + 7) % 7) || 7);
  const cenario = CENARIOS.find((c) => c.id === simCenario)!;
  const dataPlantao = somarDias(proximoSabado, cenario.desloc);
  const feriados = new Set(cenario.feriado ? [dataPlantao] : []);
  const regras: RegraFolga[] = ANOS.flatMap((ano) =>
    LINHAS.map((l) => ({ ano, tipoDia: l.tipo, dias: valor(chave(ano, l.tipo)), ativa: valor(chave(ano, l.tipo)) > 0 })),
  );
  const folgas = new Set(folgasPlanejadas({ regras, ano: simAno, data: dataPlantao, tipo: cenario.tipo, feriados }));
  const diasSim = Array.from({ length: 7 }, (_, i) => somarDias(dataPlantao, i - 1));
  const folgasFora = [...folgas].filter((d) => !diasSim.includes(d));

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
      <section aria-labelledby="t-regras" className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
        <div className="flex items-baseline justify-between gap-3 px-5 pb-3 pt-4">
          <h2 id="t-regras" className="text-base font-semibold tracking-tight text-navy">
            Dias de folga depois do plantão
          </h2>
          <span className="text-xs text-ink-muted">0 = sem folga</span>
        </div>
        <div className="overflow-x-auto border-t border-line">
          <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
            <caption className="sr-only">Dias de folga por tipo de plantão e ano</caption>
            <thead className="bg-bg/60">
              <tr>
                <th scope="col" className="border-b border-line px-5 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Tipo de plantão
                </th>
                {ANOS.map((a) => (
                  <th key={a} scope="col" className="border-b border-line px-4 py-2.5">
                    <EtiquetaAno ano={a} />
                    <span className="sr-only"> {a}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {LINHAS.map((l) => (
                <tr key={l.tipo} className="[&>*]:border-b [&>*]:border-line [&:last-child>*]:border-0">
                  <th scope="row" className="w-[34%] px-5 py-3.5 text-left align-middle">
                    <span className="block text-[13.5px] font-semibold text-navy">{l.rotulo}</span>
                    <span className="block text-xs font-normal text-ink-muted">{l.ajuda}</span>
                  </th>
                  {ANOS.map((a) => {
                    const k = chave(a, l.tipo);
                    const n = valor(k);
                    const mudou = n !== (originais[k] ?? 0);
                    const rotulo = `${l.rotulo}, ${a}`;
                    return (
                      <td key={a} className="px-4 py-3.5 align-middle">
                        <div className="flex flex-col gap-1.5">
                          <div
                            role="group"
                            aria-label={`${rotulo}: dias de folga`}
                            className={`inline-flex w-fit items-center overflow-hidden rounded-xl border bg-surface ${
                              mudou ? "border-petrol ring-[3px] ring-petrol/15" : "border-line"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => mudar(k, -1)}
                              disabled={n === 0}
                              aria-label={`Menos um dia: ${rotulo}`}
                              className="grid h-8 w-8 place-items-center text-ink-secondary hover:bg-bg disabled:opacity-40"
                            >
                              <Minus size={14} aria-hidden="true" />
                            </button>
                            <output aria-live="polite" className="min-w-8 text-center font-semibold tabular-nums text-navy">
                              {n}
                            </output>
                            <button
                              type="button"
                              onClick={() => mudar(k, 1)}
                              disabled={n === 7}
                              aria-label={`Mais um dia: ${rotulo}`}
                              className="grid h-8 w-8 place-items-center text-ink-secondary hover:bg-bg disabled:opacity-40"
                            >
                              <Plus size={14} aria-hidden="true" />
                            </button>
                          </div>
                          <span className={`text-xs ${n === 0 ? "text-ink-muted" : "text-ink-secondary"}`}>{descreverRegra(l.tipo, n)}</span>
                          {exemplos.has(k) && !mudou && (
                            <span className="w-fit rounded bg-warning/10 px-1.5 text-[11px] font-semibold text-warning">exemplo</span>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-bg/60 px-5 py-3">
          <p className="max-w-[56ch] text-xs text-ink-muted">
            Se um plantão se encaixa em mais de uma regra (ex.: noturno de sábado), cada regra gera a sua folga; se caírem no
            mesmo dia, vira uma folga só.
          </p>
          <div className="flex items-center gap-3">
            {alteradas.length > 0 && (
              <span className="text-[13px] font-semibold text-petrol-text">
                {alteradas.length} alteraç{alteradas.length > 1 ? "ões" : "ão"} não salva{alteradas.length > 1 ? "s" : ""}
              </span>
            )}
            <button
              type="button"
              disabled={pendente || alteradas.length === 0}
              onClick={salvar}
              className="rounded-lg bg-navy px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-50"
            >
              {pendente ? "Salvando..." : "Salvar regras"}
            </button>
          </div>
        </div>
        <div aria-live="polite" className="px-5">
          {mensagem?.erro && <p role="alert" className="pb-3 text-sm text-danger">{mensagem.erro}</p>}
          {mensagem?.ok && <p role="status" className="pb-3 text-sm text-success">{mensagem.ok}</p>}
        </div>
      </section>

      <div className="flex flex-col gap-6">
        <section aria-labelledby="t-simular" className="rounded-2xl border border-line bg-surface shadow-card">
          <div className="flex items-baseline justify-between gap-3 px-5 pb-3 pt-4">
            <h2 id="t-simular" className="text-base font-semibold tracking-tight text-navy">Simular</h2>
            <span className="text-xs text-ink-muted">com os valores da tabela</span>
          </div>
          <div className="px-5 pb-5">
            <div className="mb-3.5 grid grid-cols-[5rem_minmax(0,1fr)] gap-2">
              <label className="grid gap-1 text-xs font-medium text-ink-secondary">
                Ano
                <select value={simAno} onChange={(e) => setSimAno(e.target.value as Ano)} className="rounded-lg border border-line bg-surface px-2 py-1.5 text-sm text-ink">
                  {ANOS.map((a) => <option key={a}>{a}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-xs font-medium text-ink-secondary">
                Plantão
                <select
                  value={simCenario}
                  onChange={(e) => setSimCenario(e.target.value as typeof simCenario)}
                  className="rounded-lg border border-line bg-surface px-2 py-1.5 text-sm text-ink"
                >
                  {CENARIOS.map((c) => <option key={c.id} value={c.id}>{c.rotulo}</option>)}
                </select>
              </label>
            </div>
            <ol className="grid grid-cols-7 gap-1" aria-label="Semana simulada">
              {diasSim.map((d) => {
                const plantao = d === dataPlantao;
                const folga = folgas.has(d);
                const naoUtil = [0, 6].includes(diaDaSemanaNumero(d)) || feriados.has(d);
                return (
                  <li
                    key={d}
                    className={`flex min-h-[4.5rem] flex-col items-center gap-1 rounded-lg border px-0.5 pb-2 pt-1.5 text-center ${
                      folga ? "border-success bg-success/5" : plantao ? "border-navy" : "border-line"
                    } ${naoUtil && !folga ? "bg-bg/60" : ""}`}
                  >
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                      {feriados.has(d) ? "fer." : SEMANA[diaDaSemanaNumero(d)]}
                    </span>
                    <span className="text-[15px] font-semibold tabular-nums text-navy">{Number(d.slice(8))}</span>
                    {plantao && (
                      <span className="rounded bg-navy px-1 text-[10px] font-semibold text-white" title={cenario.tipo === "DAY" ? "Diurno" : "Noturno"}>
                        {cenario.tipo === "DAY" ? "Diu." : "Not."}
                      </span>
                    )}
                    {folga && <span className="rounded bg-success/10 px-1 text-[10px] font-semibold text-success">Folga</span>}
                  </li>
                );
              })}
            </ol>
            <p className="mt-3 text-[13px] text-ink-secondary" aria-live="polite">
              {folgas.size === 0 ? (
                <>
                  <strong className="text-navy">{simAno}</strong>: este plantão não gera folga.
                </>
              ) : (
                <>
                  <strong className="text-navy">{simAno}</strong>: folga na{" "}
                  {[...folgas].map((d, i) => (
                    <span key={d}>
                      {i > 0 && (i === folgas.size - 1 ? " e na " : ", na ")}
                      <strong className="text-navy">{SEMANA_LONGA[diaDaSemanaNumero(d)]}</strong>
                    </span>
                  ))}
                  {folgasFora.length > 0 && " (fora da semana mostrada)"}.
                </>
              )}
            </p>
          </div>
        </section>
        {lateral}
      </div>
    </div>
  );
}
