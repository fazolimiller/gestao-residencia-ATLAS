"use client";

import { useState, useTransition } from "react";
import { alternarServicoAtivo, excluirServico } from "@/server/cadastros-acoes";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { ROTULO_TIPO, ROTULO_USO, type DadosServico } from "./campos-servico";
import { PainelServico } from "./painel-servico";
import { CORES_SERVICO, corDoServico } from "@/lib/escala/cores";

/**
 * Uma linha da tabela de serviços. `uso`: residentes com estágio no serviço no ano (null quando o
 * serviço é só de escala diária). `usado`: se já tem estágio, plantão ou escala diária (não pode ser excluído).
 */
export function LinhaServico({
  servico,
  uso,
  totalResidentes,
  usado,
  ano,
}: {
  servico: DadosServico;
  uso: number | null;
  totalResidentes: number;
  usado: boolean;
  ano: number;
}) {
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const ativo = servico.ativo !== false;

  return (
    <tr className={`align-middle [&>td]:border-b [&>td]:border-line ${ativo ? "" : "text-ink-muted"}`}>
      <td className="px-4 py-3">
        <span className={`block text-[13.5px] font-semibold ${ativo ? "text-navy" : "text-ink-muted"}`}>{servico.nome}</span>
        {!usado && <span className="block text-xs text-ink-muted">nunca usado</span>}
        {mensagem && (
          <span role="alert" className="mt-1 block text-xs text-danger">
            {mensagem}
          </span>
        )}
      </td>
      <td className="px-4 py-3">
        <span
          title={`Cor no quadro de rodízio: ${CORES_SERVICO[corDoServico(servico.cor, servico.tipo)].nome}`}
          className={`whitespace-nowrap rounded-md px-2 py-0.5 text-[11.5px] font-semibold ${CORES_SERVICO[corDoServico(servico.cor, servico.tipo)].classe}`}
        >
          {ROTULO_TIPO[servico.tipo]}
        </span>
      </td>
      <td className="px-4 py-3">
        <span className="flex flex-wrap gap-1">
          {servico.usos.map((u) => (
            <span key={u} className="whitespace-nowrap rounded-md border border-line px-1.5 text-[11.5px] text-ink-secondary">
              {ROTULO_USO[u]}
            </span>
          ))}
          {servico.rotina && (
            <span className="whitespace-nowrap rounded-md border border-petrol/40 bg-active px-1.5 text-[11.5px] text-petrol-text">Rotina</span>
          )}
        </span>
      </td>
      <td className="px-4 py-3 tabular-nums">
        {servico.usos.includes("DAILY") && servico.cobertura > 0 ? (
          <span className="font-semibold text-navy">
            {servico.cobertura} residente{servico.cobertura > 1 ? "s" : ""}
          </span>
        ) : (
          <span className="text-ink-muted">—</span>
        )}
      </td>
      <td className="px-4 py-3">
        {uso === null ? (
          <span className="text-xs text-ink-muted">Escala diária</span>
        ) : (
          <span className="flex items-center gap-2 whitespace-nowrap text-xs text-ink-secondary">
            <span className="h-1.5 w-20 overflow-hidden rounded-full bg-active" aria-hidden="true">
              <span
                className="block h-full rounded-full bg-petrol/70"
                style={{ width: `${totalResidentes ? Math.min(100, (uso / totalResidentes) * 100) : 0}%` }}
              />
            </span>
            {uso} de {totalResidentes}
            <span className="sr-only"> residentes com estágio em {ano}</span>
          </span>
        )}
      </td>
      <td className="px-4 py-3">
        <button
          type="button"
          role="switch"
          aria-checked={ativo}
          aria-label={`${servico.nome} ativo`}
          disabled={pendente}
          onClick={() =>
            iniciar(async () => {
              const r = await alternarServicoAtivo(servico.id!);
              setMensagem(r.erro ?? null);
            })
          }
          className="inline-flex items-center gap-2 text-[13px] text-ink-secondary disabled:opacity-60"
        >
          <span className={`relative h-[18px] w-8 shrink-0 rounded-full transition-colors ${ativo ? "bg-success" : "bg-line"}`} aria-hidden="true">
            <span
              className={`absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-[left] ${ativo ? "left-4" : "left-0.5"}`}
            />
          </span>
          {ativo ? "Ativo" : "Inativo"}
        </button>
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-right">
        <span className="inline-flex items-center gap-3">
          <PainelServico servico={servico} />
          <BotaoAcao
            acao={excluirServico.bind(null, servico.id!)}
            rotulo="Excluir"
            variante="discreto"
            perigo
            tituloConfirmacao="Excluir serviço?"
            confirmacao={
              usado
                ? `O serviço "${servico.nome}" já tem estágios, plantões ou escalas diárias e não pode ser excluído sem apagar esse histórico. Para tirá-lo das listas, use Desativar.`
                : `O serviço "${servico.nome}" será apagado permanentemente.`
            }
          />
        </span>
      </td>
    </tr>
  );
}
