"use client";

import { useFormulario } from "@/lib/use-formulario";
import { useState, useTransition } from "react";
import { alternarServicoAtivo, atualizarServico, excluirServico } from "@/server/cadastros-acoes";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { BotaoPrimario, Erro } from "@/components/ui/campos";
import { CamposServico, ROTULO_TIPO, ROTULO_USO, type DadosServico } from "./campos-servico";

function Edicao({ servico, aoFechar }: { servico: DadosServico; aoFechar: () => void }) {
  const [estado, acao, pendente] = useFormulario(
    async (anterior: { erro?: string; ok?: string }, dados: FormData) => {
      const resultado = await atualizarServico(servico.id!, anterior, dados);
      if (resultado.ok) aoFechar();
      return resultado;
    },
    {},
  );
  return (
    <form onSubmit={acao} className="flex flex-col gap-4 py-3">
      <CamposServico prefixo={servico.id!} inicial={servico} />
      <Erro mensagem={estado.erro} />
      <div className="flex gap-2">
        <div className="w-40">
          <BotaoPrimario pendente={pendente}>{pendente ? "Salvando..." : "Salvar"}</BotaoPrimario>
        </div>
        <button
          type="button"
          onClick={aoFechar}
          className="rounded-md border border-line px-4 py-2.5 text-sm font-medium text-ink-secondary hover:bg-bg"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}

export function LinhaServico({ servico }: { servico: DadosServico }) {
  const [editando, setEditando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  if (editando) {
    return (
      <li>
        <Edicao servico={servico} aoFechar={() => setEditando(false)} />
      </li>
    );
  }

  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-3">
      <div className={servico.ativo ? "" : "opacity-60"}>
        <div className="font-medium text-navy">
          {servico.nome}
          {!servico.ativo && <span className="ml-2 text-xs font-normal text-danger">Desativado</span>}
        </div>
        <div className="text-xs text-ink-muted">
          {ROTULO_TIPO[servico.tipo]} · {servico.usos.map((u) => ROTULO_USO[u]).join(", ")}
          {servico.cobertura > 0 && ` · exige ${servico.cobertura} por dia útil`}
        </div>
        {mensagem && (
          <p role="status" className="mt-1 text-xs text-danger">
            {mensagem}
          </p>
        )}
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setEditando(true)}
          className="rounded-md border border-navy px-3 py-1.5 text-xs font-medium text-navy hover:bg-bg"
        >
          Editar
        </button>
        <button
          type="button"
          disabled={pendente}
          onClick={() =>
            iniciar(async () => {
              const r = await alternarServicoAtivo(servico.id!);
              setMensagem(r.erro ?? null);
            })
          }
          className="rounded-md border border-line px-3 py-1.5 text-xs font-medium text-ink-secondary hover:bg-bg disabled:opacity-60"
        >
          {servico.ativo ? "Desativar" : "Reativar"}
        </button>
        <BotaoAcao
          acao={excluirServico.bind(null, servico.id!)}
          rotulo="Excluir"
          variante="discreto"
          perigo
          tituloConfirmacao="Excluir serviço?"
          confirmacao={`O serviço "${servico.nome}" será apagado permanentemente. Se ele já tiver estágios, plantões ou escalas diárias, a exclusão é recusada e você deve usar Desativar.`}
        />
      </div>
    </li>
  );
}
