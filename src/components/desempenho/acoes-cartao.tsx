"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useFormulario } from "@/lib/use-formulario";
import { abrirRodada, arquivarRodada, excluirRodada } from "@/server/rodadas-acoes";
import { ROTULO_TIPO, type TipoFormulario } from "@/lib/desempenho/formularios";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { Campo, Erro } from "@/components/ui/campos";
import { MenuAcoes } from "@/components/ui/menu-acoes";

/**
 * Abertura de uma rodada direto no cartão do período (quadrimestre ou semestre): o botão "Abrir" revela o campo de prazo
 * (divulgação progressiva) e a confirmação.
 */
export function AbrirNoCartao({
  tipo,
  chave,
  rotuloPeriodo,
}: {
  tipo: TipoFormulario;
  chave: string;
  rotuloPeriodo: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [estado, enviar, pendente] = useFormulario(abrirRodada.bind(null, tipo), {});
  const id = useId();

  if (!aberto) {
    return (
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="w-full rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy/90"
      >
        Abrir {ROTULO_TIPO[tipo]}
        <span className="sr-only"> do {rotuloPeriodo}</span>
      </button>
    );
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-2.5">
      <input type="hidden" name="periodo" value={chave} />
      <Campo rotulo="Prazo para responder" id={`prazo-${id}`} name="prazo" type="date" required />
      <p className="text-[11px] leading-snug text-ink-muted">
        Usa a versão do formulário em uso hoje. {tipo === "EVALUATION"
          ? "Depois do prazo, continua aberta até todos responderem ou até a coordenação finalizar."
          : "Fica aberta até a coordenação julgar as respostas e finalizar."}
      </p>
      <Erro mensagem={estado.erro} />
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pendente}
          className="flex-1 rounded-xl bg-navy px-3 py-2 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-60"
        >
          {pendente ? "Abrindo..." : "Confirmar abertura"}
        </button>
        <button
          type="button"
          onClick={() => setAberto(false)}
          className="rounded-xl border border-line px-3 py-2 text-sm text-ink-secondary hover:bg-bg"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}

/** Texto da confirmação de exclusão (o que é apagado em cada tipo). */
function oQueApaga(tipo: TipoFormulario): string {
  return tipo === "EVALUATION"
    ? "a rodada, todas as respostas e as notas (Ético-profissional e Prática provisória) que ela publicou no Histórico"
    : "a rodada e todas as respostas, inclusive as respostas abertas";
}

/**
 * Excluir na tela de resultado da rodada (inclusive de anos que já passaram, que não aparecem mais
 * nos cartões). Depois de excluir, volta para a lista.
 */
export function BotaoExcluirRodada({
  tipo,
  rodadaId,
  rotuloPeriodo,
  destino,
}: {
  tipo: TipoFormulario;
  rodadaId: string;
  rotuloPeriodo: string;
  destino: string;
}) {
  const router = useRouter();
  const nome = ROTULO_TIPO[tipo];
  return (
    <BotaoAcao
      acao={async () => {
        const r = await excluirRodada(rodadaId);
        if (!r.erro) router.replace(destino);
        return r;
      }}
      rotulo={`Excluir ${nome}`}
      variante="discreto"
      perigo
      tituloConfirmacao={`Excluir a ${nome} do ${rotuloPeriodo}?`}
      confirmacao={`Isto apaga ${oQueApaga(tipo)}. Não pode ser desfeito.`}
    />
  );
}

/**
 * Ações secundárias da rodada num menu discreto: arquivar/desarquivar (só finalizada) e excluir,
 * separada e em vermelho, sempre com confirmação.
 */
export function MenuRodada({
  tipo,
  rodadaId,
  rotuloPeriodo,
  finalizada,
  arquivada,
}: {
  tipo: TipoFormulario;
  rodadaId: string;
  rotuloPeriodo: string;
  finalizada: boolean;
  arquivada: boolean;
}) {
  const nome = ROTULO_TIPO[tipo];
  const apaga = oQueApaga(tipo);
  return (
    <MenuAcoes rotulo={`Mais ações: ${nome} do ${rotuloPeriodo}`}>
      {finalizada && (
        <BotaoAcao
          acao={arquivarRodada.bind(null, rodadaId, !arquivada)}
          rotulo={arquivada ? "Desarquivar" : "Arquivar resultados"}
          variante="menu"
          tituloConfirmacao={arquivada ? "Desarquivar os resultados?" : "Arquivar os resultados?"}
          confirmacao={
            arquivada
              ? "Os resultados voltam a aparecer para quem foi avaliado e nas listas ativas."
              : "Os resultados deixam de aparecer para quem foi avaliado e nos lembretes. Nada é apagado."
          }
        />
      )}
      <BotaoAcao
        acao={excluirRodada.bind(null, rodadaId)}
        rotulo={`Excluir ${nome}`}
        variante="menu"
        perigo
        tituloConfirmacao={`Excluir a ${nome} do ${rotuloPeriodo}?`}
        confirmacao={`Isto apaga ${apaga}. Não pode ser desfeito.`}
      />
    </MenuAcoes>
  );
}
