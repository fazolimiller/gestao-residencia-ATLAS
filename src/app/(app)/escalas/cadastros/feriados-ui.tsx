"use client";

import { useFormulario } from "@/lib/use-formulario";
import { criarFeriado, excluirFeriado, importarFeriados } from "@/server/cadastros-acoes";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { CampoData } from "@/components/ui/campo-data";

export function BotaoExcluirFeriado({ id, nome }: { id: string; nome: string }) {
  return (
    <BotaoAcao
      acao={excluirFeriado.bind(null, id)}
      rotulo="Excluir"
      variante="discreto"
      perigo
      tituloConfirmacao={`Excluir "${nome}"?`}
      confirmacao="O feriado deixa de contar nas escalas e nas regras de folga."
    />
  );
}

/** Cadastro rápido em uma linha: data e nome. */
export function NovoFeriado() {
  const [estado, acao, pendente] = useFormulario(criarFeriado, {});
  return (
    <form onSubmit={acao} key={estado.ok ?? "novo"} className="border-b border-line bg-bg/60 px-4 py-3">
      <div className="grid grid-cols-[8.5rem_minmax(0,1fr)_auto] items-center gap-2 max-sm:grid-cols-2">
        <label htmlFor="feriado-data" className="sr-only">Data</label>
        <CampoData id="feriado-data" name="data" required className="w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-sm" />
        <label htmlFor="feriado-nome" className="sr-only">Nome do feriado</label>
        <input
          id="feriado-nome"
          name="nome"
          required
          maxLength={80}
          placeholder="Nome do feriado local"
          className="min-w-0 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-sm"
        />
        <button
          type="submit"
          disabled={pendente}
          className="rounded-lg bg-navy px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-navy/90 disabled:opacity-60 max-sm:col-span-2"
        >
          {pendente ? "Salvando..." : "Adicionar"}
        </button>
      </div>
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
