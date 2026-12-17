"use client";

import { useFormulario } from "@/lib/use-formulario";
import { criarFeriado, excluirFeriado, importarFeriados } from "@/server/cadastros-acoes";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { CampoData } from "@/components/ui/campo-data";

export function BotaoExcluirFeriado({ ids, nome }: { ids: string[]; nome: string }) {
  return (
    <BotaoAcao
      acao={excluirFeriado.bind(null, ids)}
      rotulo="Excluir"
      variante="discreto"
      perigo
      tituloConfirmacao={`Excluir "${nome}"?`}
      confirmacao={
        ids.length > 1
          ? `Os ${ids.length} dias do período deixam de contar nas escalas e nas regras de folga.`
          : "O feriado deixa de contar nas escalas e nas regras de folga."
      }
    />
  );
}

/** Cadastro rápido: data (ou período, preenchendo "Até") e nome. */
export function NovoFeriado() {
  const [estado, acao, pendente] = useFormulario(criarFeriado, {});
  const campo = "w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-sm";
  const rotulo = "mb-1 block text-[11px] font-semibold uppercase tracking-wider text-ink-muted";
  return (
    <form onSubmit={acao} key={estado.ok ?? "novo"} className="border-b border-line bg-bg/60 px-4 py-3">
      <div className="grid grid-cols-2 items-end gap-2">
        <div>
          <label htmlFor="feriado-data" className={rotulo}>
            De
          </label>
          <CampoData id="feriado-data" name="data" required className={campo} />
        </div>
        <div>
          <label htmlFor="feriado-ate" className={rotulo}>
            Até <span className="font-normal normal-case tracking-normal">(opcional)</span>
          </label>
          <CampoData id="feriado-ate" name="ate" className={campo} />
        </div>
        <div className="col-span-2 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
          <div>
            <label htmlFor="feriado-nome" className={rotulo}>
              Nome
            </label>
            <input
              id="feriado-nome"
              name="nome"
              required
              maxLength={80}
              placeholder="Nome do feriado local"
              className={`min-w-0 ${campo}`}
            />
          </div>
          <button
            type="submit"
            disabled={pendente}
            className="rounded-lg bg-navy px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-navy/90 disabled:opacity-60"
          >
            {pendente ? "Salvando..." : "Adicionar"}
          </button>
        </div>
      </div>
      <p className="mt-1.5 text-[11.5px] text-ink-muted">
        Para um período, preencha também &quot;Até&quot;: cada dia conta como feriado.
      </p>
      {estado.erro && (
        <p role="alert" className="mt-2 text-xs text-danger">
          {estado.erro}
        </p>
      )}
      {estado.ok && (
        <p role="status" className="mt-2 text-xs text-success">
          {estado.ok}
        </p>
      )}
    </form>
  );
}

export function ImportarNacionais({ ano }: { ano: number }) {
  const [estado, acao, pendente] = useFormulario(importarFeriados, {});
  return (
    <form onSubmit={acao} className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-bg/60 px-4 py-3 text-[13px] text-ink-secondary">
      <input type="hidden" name="ano" value={ano} />
      <span role={estado.ok || estado.erro ? "status" : undefined} className={estado.erro ? "text-danger" : estado.ok ? "text-success" : ""}>
        {estado.erro ?? estado.ok ?? "Faltando algum nacional?"}
      </span>
      <button
        type="submit"
        disabled={pendente}
        className="rounded-lg border border-line bg-surface px-3 py-1.5 text-[13px] font-medium text-navy hover:border-ink-muted/40 disabled:opacity-60"
      >
        {pendente ? "Importando..." : `Importar nacionais de ${ano}`}
      </button>
    </form>
  );
}
