"use client";

import Link from "next/link";
import { useFormulario } from "@/lib/use-formulario";
import { naoAvaliarStaff, salvarFeedback } from "@/server/rodadas-acoes";
import type { ConteudoFormulario } from "@/lib/desempenho/formularios";
import { FormularioLikert, type RespostaAnterior } from "@/components/desempenho/formulario-likert";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { BotaoPrimario, Erro } from "@/components/ui/campos";

export function RespostaFeedback({
  rodadaId,
  alvoId,
  nomeAlvo,
  conteudo,
  respostas,
  comentario,
  fechada,
}: {
  rodadaId: string;
  alvoId: string;
  nomeAlvo: string;
  conteudo: ConteudoFormulario;
  respostas?: RespostaAnterior[];
  comentario: string | null;
  fechada: boolean;
}) {
  const [estado, enviar, pendente] = useFormulario(salvarFeedback.bind(null, rodadaId, alvoId), {});

  if (fechada) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-6 shadow-card">
        <p className="mb-4 text-sm text-ink-secondary">Este feedback foi finalizado e não aceita mais respostas.</p>
        <FormularioLikert tipo="FEEDBACK" conteudo={conteudo} previa respostas={respostas} comentario={comentario} />
      </section>
    );
  }

  return (
    <form onSubmit={enviar} className="rounded-2xl border border-line bg-surface p-6 shadow-card">
      <FormularioLikert tipo="FEEDBACK" conteudo={conteudo} respostas={respostas} comentario={comentario} />
      <div className="mt-5 flex flex-col gap-3" aria-live="polite">
        <Erro mensagem={estado.erro} />
        {estado.ok && (
          <p role="status" className="text-sm text-success">
            {estado.ok}{" "}
            <Link href={`/desempenho/feedback/${rodadaId}`} className="font-medium underline">
              Voltar à lista
            </Link>
          </p>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-start gap-3 border-t border-line pt-4">
        <div className="w-56">
          <BotaoPrimario pendente={pendente}>{pendente ? "Enviando..." : "Enviar feedback"}</BotaoPrimario>
        </div>
        <BotaoAcao
          acao={naoAvaliarStaff.bind(null, rodadaId, alvoId)}
          rotulo="Não avaliar"
          variante="discreto"
          mostrarSucesso
          tituloConfirmacao={`Não avaliar ${nomeAlvo}?`}
          confirmacao="Você não dará feedback a esta pessoa neste semestre. Enquanto o feedback estiver aberto, você pode voltar e avaliar."
        />
      </div>
    </form>
  );
}
