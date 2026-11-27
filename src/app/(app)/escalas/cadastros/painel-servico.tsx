"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { useFormulario } from "@/lib/use-formulario";
import { atualizarServico, criarServico } from "@/server/cadastros-acoes";
import { BotaoPrimario, Erro } from "@/components/ui/campos";
import { CamposServico, type DadosServico } from "./campos-servico";

/**
 * Painel lateral para criar ou editar um serviço. Sem `servico`, o botão é "Novo serviço";
 * com `servico`, é o "Editar" da linha da tabela.
 */
export function PainelServico({ servico }: { servico?: DadosServico }) {
  const [aberto, setAberto] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const novo = !servico;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) d.showModal();
    if (!aberto && d.open) d.close();
  }, [aberto]);

  return (
    <>
      {novo ? (
        <button
          type="button"
          onClick={() => setAberto(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-navy px-3.5 py-2 text-sm font-semibold text-white hover:bg-navy/90"
        >
          <Plus size={16} aria-hidden="true" />
          Novo serviço
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setAberto(true)}
          aria-label={`Editar ${servico.nome}`}
          className="text-[13px] font-medium text-petrol-text hover:underline"
        >
          Editar
        </button>
      )}
      <dialog
        ref={ref}
        onClose={() => setAberto(false)}
        aria-labelledby={`painel-${servico?.id ?? "novo"}`}
        className="ml-auto mr-0 mt-0 h-dvh max-h-dvh w-[min(26rem,100vw)] max-w-none whitespace-normal bg-surface p-0 text-left text-ink shadow-flutuante backdrop:bg-navy/35"
      >
        {aberto && <Conteudo servico={servico} aoFechar={() => setAberto(false)} />}
      </dialog>
    </>
  );
}

function Conteudo({ servico, aoFechar }: { servico?: DadosServico; aoFechar: () => void }) {
  const [estado, acao, pendente] = useFormulario(
    async (anterior: { erro?: string; ok?: string }, dados: FormData) => {
      const r = servico?.id ? await atualizarServico(servico.id, anterior, dados) : await criarServico(anterior, dados);
      if (r.ok) aoFechar();
      return r;
    },
    {},
  );
  const id = `painel-${servico?.id ?? "novo"}`;
  return (
    <form onSubmit={acao} className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
        <h2 id={id} className="text-lg font-semibold tracking-tight text-navy">
          {servico ? "Editar serviço" : "Novo serviço"}
        </h2>
        <button type="button" onClick={aoFechar} aria-label="Fechar" className="rounded-lg p-1.5 text-ink-muted hover:bg-bg">
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-6 py-5">
        <CamposServico prefixo={servico?.id ?? "novo"} inicial={servico} />
        <div className="mt-4">
          <Erro mensagem={estado.erro} />
        </div>
      </div>
      <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
        <button
          type="button"
          onClick={aoFechar}
          className="rounded-lg border border-line px-4 py-2.5 text-sm font-medium text-ink-secondary hover:bg-bg"
        >
          Cancelar
        </button>
        <div className="w-40">
          <BotaoPrimario pendente={pendente}>{pendente ? "Salvando..." : servico ? "Salvar" : "Cadastrar serviço"}</BotaoPrimario>
        </div>
      </div>
    </form>
  );
}
