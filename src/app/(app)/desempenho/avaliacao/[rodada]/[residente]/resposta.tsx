"use client";

import Link from "next/link";
import { useFormulario } from "@/lib/use-formulario";
import { naoAvaliarResidente, salvarAvaliacao } from "@/server/rodadas-acoes";
import type { ConteudoFormulario } from "@/lib/desempenho/formularios";
import { FormularioLikert, type RespostaAnterior } from "@/components/desempenho/formulario-likert";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { ArrowRight, Loader2 } from "lucide-react";
import { Erro } from "@/components/ui/campos";

export function RespostaAvaliacao({
  rodadaId,
  residenteId,
  nomeResidente,
  conteudo,
  respostas,
  comentario,
  fechada,
  haProximo,
}: {
  rodadaId: string;
  residenteId: string;
  nomeResidente: string;
  conteudo: ConteudoFormulario;
  respostas?: RespostaAnterior[];
  comentario: string | null;
  fechada: boolean;
  /** Há outro residente pendente: o botão principal leva a ele; se não, volta à lista. */
  haProximo: boolean;
}) {
  const [estado, enviar, pendente] = useFormulario(salvarAvaliacao.bind(null, rodadaId, residenteId), {});
  const classeBotao =
    "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold disabled:opacity-70";

  if (fechada) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-6 shadow-card">
        <p className="mb-4 text-sm text-ink-secondary">Esta avaliação foi finalizada e não aceita mais respostas.</p>
        <FormularioLikert tipo="EVALUATION" conteudo={conteudo} previa respostas={respostas} comentario={comentario} />
      </section>
    );
  }

  return (
    <form onSubmit={enviar} className="rounded-2xl border border-line bg-surface p-6 shadow-card">
      <FormularioLikert tipo="EVALUATION" conteudo={conteudo} respostas={respostas} comentario={comentario} />
      <div className="mt-5 flex flex-col gap-3" aria-live="polite">
        <Erro mensagem={estado.erro} />
        {estado.ok && (
          <p role="status" className="text-sm text-success">
            {estado.ok}{" "}
            <Link href={`/desempenho/avaliacao/${rodadaId}`} className="font-medium underline">
              Voltar à lista
            </Link>
          </p>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-start gap-3 border-t border-line pt-4">
        {/* Ação principal: salvar e seguir para o próximo residente pendente, sem voltar à lista. */}
        <button
          type="submit"
          name="seguir"
          value="proximo"
          disabled={pendente}
          className={`${classeBotao} bg-navy text-white shadow-card hover:bg-navy/90 hover:shadow-realce`}
        >
          {pendente && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
          {pendente ? "Salvando..." : haProximo ? "Salvar e ir para o próximo" : "Salvar e voltar à lista"}
          {!pendente && <ArrowRight size={16} aria-hidden="true" />}
        </button>
        <button
          type="submit"
          disabled={pendente}
          className={`${classeBotao} border border-navy text-navy hover:bg-bg`}
        >
          Salvar avaliação
        </button>
        <BotaoAcao
          acao={naoAvaliarResidente.bind(null, rodadaId, residenteId)}
          rotulo="Não avaliar este residente"
          variante="discreto"
          mostrarSucesso
          tituloConfirmacao="Não avaliar este residente?"
          confirmacao={`Você não dará notas a ${nomeResidente} neste quadrimestre. Enquanto a rodada estiver aberta, você pode voltar e avaliar.`}
        />
      </div>
    </form>
  );
}
