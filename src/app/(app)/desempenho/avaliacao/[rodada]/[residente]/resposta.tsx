"use client";

import Link from "next/link";
import { useFormulario } from "@/lib/use-formulario";
import { naoAvaliarResidente, salvarAvaliacao } from "@/server/rodadas-acoes";
import type { ConteudoFormulario } from "@/lib/desempenho/formularios";
import { FormularioLikert, type RespostaAnterior } from "@/components/desempenho/formulario-likert";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { BotaoPrimario, Erro } from "@/components/ui/campos";

export function RespostaAvaliacao({
  rodadaId,
  residenteId,
  nomeResidente,
  conteudo,
  respostas,
  comentario,
  fechada,
}: {
  rodadaId: string;
  residenteId: string;
  nomeResidente: string;
  conteudo: ConteudoFormulario;
  respostas?: RespostaAnterior[];
  comentario: string | null;
  fechada: boolean;
}) {
  const [estado, enviar, pendente] = useFormulario(salvarAvaliacao.bind(null, rodadaId, residenteId), {});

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
        <div className="w-56">
          <BotaoPrimario pendente={pendente}>{pendente ? "Salvando..." : "Salvar avaliação"}</BotaoPrimario>
        </div>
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
