"use client";

import { useState, useTransition } from "react";
import { salvarRegraFolga } from "@/server/escala-acoes";

type Ano = "ME1" | "ME2" | "ME3";
type TipoDia = "SATURDAY" | "SUNDAY" | "HOLIDAY" | "NIGHT_SHIFT";

export type CelulaRegra = { ano: Ano; tipoDia: TipoDia; dias: number; ativa: boolean; exemplo: boolean };

const ANOS: Ano[] = ["ME1", "ME2", "ME3"];
const LINHAS: { tipo: TipoDia; rotulo: string; ajuda: string }[] = [
  { tipo: "SATURDAY", rotulo: "Plantão no sábado", ajuda: "Folga N dias depois (2 = segunda-feira)" },
  { tipo: "SUNDAY", rotulo: "Plantão no domingo", ajuda: "Folga N dias depois" },
  { tipo: "HOLIDAY", rotulo: "Plantão em feriado", ajuda: "Folga N dias depois" },
  { tipo: "NIGHT_SHIFT", rotulo: "Plantão noturno (19h às 22h)", ajuda: "Folga N dias depois" },
];

export function EditorRegras({ iniciais }: { iniciais: CelulaRegra[] }) {
  const chave = (a: Ano, t: TipoDia) => `${a}|${t}`;
  const [valores, setValores] = useState<Record<string, number>>(
    Object.fromEntries(iniciais.map((c) => [chave(c.ano, c.tipoDia), c.ativa ? c.dias : 0])),
  );
  const exemplos = new Set(iniciais.filter((c) => c.exemplo).map((c) => chave(c.ano, c.tipoDia)));
  const [mensagem, setMensagem] = useState<{ erro?: string; ok?: string } | null>(null);
  const [pendente, iniciar] = useTransition();

  function salvar() {
    iniciar(async () => {
      const originais = new Map(iniciais.map((c) => [chave(c.ano, c.tipoDia), c.ativa ? c.dias : 0]));
      let salvas = 0;
      for (const ano of ANOS) {
        for (const l of LINHAS) {
          const k = chave(ano, l.tipo);
          const dias = valores[k] ?? 0;
          if (dias === (originais.get(k) ?? 0) && !exemplos.has(k)) continue;
          const r = await salvarRegraFolga({ ano, tipoDia: l.tipo, dias, ativa: dias > 0 });
          if (r.erro) {
            setMensagem({ erro: `${ano} · ${l.rotulo}: ${r.erro}` });
            return;
          }
          salvas++;
        }
      }
      setMensagem({
        ok: salvas
          ? "Regras salvas. Use \"Recalcular folgas\" para aplicar aos plantões já atribuídos."
          : "Nenhuma alteração para salvar.",
      });
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-[520px] text-left text-sm">
          <caption className="sr-only">Dias de folga por tipo de plantão e ano</caption>
          <thead className="border-b border-line text-ink-secondary">
            <tr>
              <th scope="col" className="py-2 pr-3 font-medium">Tipo de plantão</th>
              {ANOS.map((a) => <th key={a} scope="col" className="px-3 py-2 font-medium">{a}</th>)}
            </tr>
          </thead>
          <tbody>
            {LINHAS.map((l) => (
              <tr key={l.tipo} className="border-b border-line last:border-0">
                <th scope="row" className="py-2.5 pr-3 text-left font-medium text-navy">
                  {l.rotulo}
                  <div className="text-xs font-normal text-ink-muted">{l.ajuda}</div>
                </th>
                {ANOS.map((a) => {
                  const k = chave(a, l.tipo);
                  return (
                    <td key={a} className="px-3 py-2">
                      <label className="sr-only" htmlFor={`r-${k}`}>{`${l.rotulo}, ${a}, dias de folga`}</label>
                      <input
                        id={`r-${k}`}
                        type="number"
                        min={0}
                        max={7}
                        value={valores[k] ?? 0}
                        onChange={(e) => setValores((v) => ({ ...v, [k]: Number(e.target.value) }))}
                        className="w-20 rounded-md border border-line bg-surface px-2 py-1.5 text-sm"
                      />
                      {exemplos.has(k) && <div className="mt-1 text-[11px] text-warning">exemplo — confirme</div>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ink-muted">
        0 = sem folga. Se um plantão se encaixar em mais de uma regra (ex.: plantão noturno de sábado), cada regra gera sua folga.
        Valores marcados como exemplo ainda não foram confirmados pela coordenação.
      </p>
      <div aria-live="polite">
        {mensagem?.erro && <p role="alert" className="text-sm text-danger">{mensagem.erro}</p>}
        {mensagem?.ok && <p role="status" className="text-sm text-success">{mensagem.ok}</p>}
      </div>
      <div>
        <button
          type="button"
          disabled={pendente}
          onClick={salvar}
          className="rounded-md bg-navy px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-60"
        >
          {pendente ? "Salvando..." : "Salvar regras"}
        </button>
      </div>
    </div>
  );
}
