"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { useFormulario } from "@/lib/use-formulario";
import { DialogoConfirmacao } from "@/components/ui/dialogo-confirmacao";
import { Erro } from "@/components/ui/campos";
import { abrirMatrizes, excluirMatriz, type EstadoMatriz } from "@/server/matrizes-acoes";
import { MAXIMO_DE_VAGAS_POR_VEZ, VAGAS_PADRAO_POR_ANO } from "@/lib/matrizes";

export type MatrizLista = {
  id: string;
  nome: string;
  /** Ano de entrada (ciclo que começa em 01/03 desse ano). */
  ciclo: number;
  /** Quantos itens já estão escalados nela (estágios, férias, plantões, escala diária e folgas). */
  itens: number;
};

const SELECT = "mt-1 block w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink";

/**
 * Matrizes de escala: vagas dos R1 que ainda não têm nome. Ficam em Usuários, junto do cadastro, porque
 * é na Nova conta que a matriz vira a conta da pessoa.
 */
export function MatrizesEscala({ matrizes, ciclos }: { matrizes: MatrizLista[]; ciclos: number[] }) {
  const [estado, acao, pendente] = useFormulario(abrirMatrizes, {});
  const [excluir, setExcluir] = useState<MatrizLista | null>(null);
  const [resultado, setResultado] = useState<EstadoMatriz | null>(null);
  const [excluindo, iniciar] = useTransition();

  const porCiclo = [...new Set(matrizes.map((m) => m.ciclo))].sort().map((c) => ({ ciclo: c, lista: matrizes.filter((m) => m.ciclo === c) }));

  function confirmarExclusao() {
    if (!excluir) return;
    iniciar(async () => {
      const r = await excluirMatriz(excluir.id);
      setResultado(r);
      if (!r.erro) setExcluir(null);
    });
  }

  return (
    <section id="matrizes" aria-labelledby="matrizes-titulo" className="mt-6 rounded-2xl border border-line bg-surface p-5 shadow-card">
      <h2 id="matrizes-titulo" className="text-base font-semibold text-navy">Matrizes de escala</h2>
      <p className="mt-1 max-w-3xl text-sm text-ink-secondary">
        Vagas dos R1 que ainda não têm nome. Abra as matrizes do ano de entrada e escale cada uma no Quadro de rodízio e na
        Escala do mês como se fosse um residente. Ao criar a conta do R1 em <strong>Nova conta</strong>, escolha a matriz:
        ela vira a conta da pessoa, com toda a escala já feita, e sai desta lista. Matrizes não entram no sistema, não
        recebem avisos e ficam fora do Desempenho.
      </p>

      <form onSubmit={acao} className="mt-4 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="matriz-ciclo" className="block text-sm font-medium text-navy">Ano de entrada</label>
          <select id="matriz-ciclo" name="ciclo" defaultValue={ciclos[1] ?? ciclos[0]} className={SELECT}>
            {ciclos.map((c) => (
              <option key={c} value={c}>
                R1 que entram em 01/03/{c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="matriz-quantidade" className="block text-sm font-medium text-navy">Quantas</label>
          <input
            id="matriz-quantidade"
            name="quantidade"
            type="number"
            min={1}
            max={MAXIMO_DE_VAGAS_POR_VEZ}
            defaultValue={VAGAS_PADRAO_POR_ANO}
            required
            className={`${SELECT} w-24`}
          />
        </div>
        <button
          type="submit"
          disabled={pendente}
          className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-60"
        >
          {pendente ? "Abrindo..." : "Abrir matrizes"}
        </button>
      </form>
      <div aria-live="polite" className="mt-2">
        <Erro mensagem={estado.erro ?? resultado?.erro} />
        {(estado.ok || resultado?.ok) && <p className="text-sm text-success">{resultado?.ok ?? estado.ok}</p>}
      </div>

      {porCiclo.length === 0 ? (
        <p className="mt-4 text-sm text-ink-muted">Nenhuma matriz aberta.</p>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          {porCiclo.map(({ ciclo, lista }) => (
            <div key={ciclo}>
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                Entrada em 01/03/{ciclo} · {lista.length} matri{lista.length === 1 ? "z" : "zes"}
              </h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {lista.map((m) => (
                  <li key={m.id} className="inline-flex items-center gap-2 rounded-xl border border-dashed border-line bg-bg/60 py-1.5 pl-3 pr-1.5 text-sm">
                    <span className="font-medium italic text-navy">{m.nome}</span>
                    <span className="text-xs text-ink-muted">
                      {m.itens === 0 ? "sem escala" : `${m.itens} ${m.itens === 1 ? "item" : "itens"} na escala`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setResultado(null);
                        setExcluir(m);
                      }}
                      aria-label={`Excluir ${m.nome}`}
                      title="Excluir a matriz"
                      className="rounded-lg p-1 text-ink-muted hover:bg-danger/5 hover:text-danger"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      <DialogoConfirmacao
        aberto={excluir !== null}
        titulo="Excluir a matriz?"
        mensagem={
          excluir
            ? `${excluir.nome} será excluída${excluir.itens > 0 ? `, com os ${excluir.itens} itens escalados nela` : ""}. Essa ação não pode ser desfeita.`
            : ""
        }
        confirmarRotulo="Excluir"
        perigo
        pendente={excluindo}
        erro={resultado?.erro}
        aoConfirmar={confirmarExclusao}
        aoCancelar={() => setExcluir(null)}
      />
    </section>
  );
}
