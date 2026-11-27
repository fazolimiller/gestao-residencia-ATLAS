"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useFormulario } from "@/lib/use-formulario";
import { atualizarServico, criarServico } from "@/server/cadastros-acoes";
import { BotaoPrimario, Erro } from "@/components/ui/campos";
import { Janela } from "@/components/ui/janela";
import { CamposServico, type DadosServico } from "./campos-servico";

/**
 * Painel lateral para criar ou editar um serviço. Sem `servico`, o botão é "Novo serviço";
 * com `servico`, é o "Editar" da linha da tabela.
 */
export function PainelServico({ servico }: { servico?: DadosServico }) {
  const [aberto, setAberto] = useState(false);
  const fechar = () => setAberto(false);

  return (
    <>
      {servico ? (
        <button
          type="button"
          onClick={() => setAberto(true)}
          aria-label={`Editar ${servico.nome}`}
          className="text-[13px] font-medium text-petrol-text hover:underline"
        >
          Editar
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setAberto(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-navy px-3.5 py-2 text-sm font-semibold text-white hover:bg-navy/90"
        >
          <Plus size={16} aria-hidden="true" />
          Novo serviço
        </button>
      )}
      <Janela aberta={aberto} aoFechar={fechar} titulo={servico ? "Editar serviço" : "Novo serviço"} lateral>
        <Formulario servico={servico} aoFechar={fechar} />
      </Janela>
    </>
  );
}

function Formulario({ servico, aoFechar }: { servico?: DadosServico; aoFechar: () => void }) {
  const [estado, acao, pendente] = useFormulario(
    async (anterior: { erro?: string; ok?: string }, dados: FormData) => {
      const r = servico?.id ? await atualizarServico(servico.id, anterior, dados) : await criarServico(anterior, dados);
      if (r.ok) aoFechar();
      return r;
    },
    {},
  );
  return (
    <form onSubmit={acao}>
      <CamposServico prefixo={servico?.id ?? "novo"} inicial={servico} />
      <div className="mt-4">
        <Erro mensagem={estado.erro} />
      </div>
      <div className="mt-6 flex justify-end gap-2 border-t border-line pt-4">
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
