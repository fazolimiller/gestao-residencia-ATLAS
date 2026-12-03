"use client";

import { useFormulario } from "@/lib/use-formulario";
import { responderTroca } from "@/server/trocas-acoes";
import { LIMITES_TROCA } from "@/lib/trocas/regras";
import { Erro } from "@/components/ui/campos";

/** Resposta única da coordenação: atendido ou negado, com texto. Depois o pedido vai para o histórico. */
export function FormularioResposta({ id }: { id: string }) {
  const [estado, enviar, pendente] = useFormulario(responderTroca.bind(null, id), {});
  const campo = `resposta-${id}`;
  return (
    <form onSubmit={enviar} className="flex flex-col gap-3">
      <fieldset>
        <legend className="text-sm font-medium text-navy">Resultado</legend>
        <div className="mt-1.5 flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="radio" name="resultado" value="GRANTED" required className="h-4 w-4 accent-petrol" />
            Atendido
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="radio" name="resultado" value="DENIED" className="h-4 w-4 accent-petrol" />
            Negado
          </label>
        </div>
      </fieldset>
      <div>
        <label htmlFor={campo} className="block text-sm font-medium text-navy">
          Resposta
        </label>
        <textarea
          id={campo}
          name="resposta"
          rows={3}
          required
          maxLength={LIMITES_TROCA.resposta.max}
          className="mt-1.5 block w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink"
        />
      </div>
      <div aria-live="polite">
        <Erro mensagem={estado.erro} />
      </div>
      <button
        type="submit"
        disabled={pendente}
        className="rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy/90 disabled:opacity-70"
      >
        {pendente ? "Enviando..." : "Responder e finalizar"}
      </button>
      <p className="text-xs text-ink-muted">
        A resposta é única e não pode ser editada. Ajustes na escala são feitos à mão na Escala do mês.
      </p>
    </form>
  );
}
