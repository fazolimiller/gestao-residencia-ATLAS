"use client";

import { useFormulario } from "@/lib/use-formulario";
import { responderOcorrencia } from "@/server/ocorrencias-acoes";
import { LIMITES_OCORRENCIA } from "@/lib/ocorrencias/regras";
import { BotaoPrimario, Erro } from "@/components/ui/campos";

/** Resposta única da coordenação: depois de enviada, fecha a ocorrência e não pode ser editada. */
export function FormularioResposta({ id }: { id: string }) {
  const [estado, enviar, pendente] = useFormulario(responderOcorrencia.bind(null, id), {});
  return (
    <form onSubmit={enviar} className="mt-3 flex flex-col gap-3">
      <label htmlFor="resposta" className="block text-sm font-medium text-navy">
        Resposta a quem enviou
      </label>
      <textarea
        id="resposta"
        name="resposta"
        rows={5}
        required
        maxLength={LIMITES_OCORRENCIA.resposta.max}
        className="block w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink"
      />
      <p className="text-xs text-ink-muted">
        A resposta é única: ela fecha a ocorrência, não pode ser editada e mostra o seu nome a quem enviou.
      </p>
      <div aria-live="polite">
        <Erro mensagem={estado.erro} />
        {estado.ok && (
          <p role="status" className="text-sm text-success">
            {estado.ok}
          </p>
        )}
      </div>
      <div className="max-w-xs">
        <BotaoPrimario pendente={pendente}>{pendente ? "Enviando..." : "Enviar resposta e fechar"}</BotaoPrimario>
      </div>
    </form>
  );
}
