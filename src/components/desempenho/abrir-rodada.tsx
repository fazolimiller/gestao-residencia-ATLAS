"use client";

import { useFormulario } from "@/lib/use-formulario";
import { abrirRodada } from "@/server/rodadas-acoes";
import type { TipoFormulario } from "@/lib/desempenho/formularios";
import { BotaoPrimario, Campo, CampoSelect, Erro } from "@/components/ui/campos";

/** Abre a Avaliação ou o Feedback de um quadrimestre, com prazo para responder. */
export function FormularioAbrirRodada({
  tipo,
  opcoes,
}: {
  tipo: TipoFormulario;
  opcoes: { valor: string; rotulo: string }[];
}) {
  const [estado, enviar, pendente] = useFormulario(abrirRodada.bind(null, tipo), {});
  return (
    <form onSubmit={enviar} className="flex flex-col gap-3" key={estado.ok ?? "abrir"}>
      <CampoSelect rotulo="Quadrimestre" id="quadrimestre" opcoes={opcoes} />
      <Campo rotulo="Prazo para responder" id="prazo" type="date" required />
      <p className="-mt-1 text-xs text-ink-muted">
        Usa a versão do formulário em uso hoje. Depois do prazo, a rodada continua aberta até todos responderem ou
        até a coordenação finalizar.
      </p>
      <Erro mensagem={estado.erro} />
      {estado.ok && (
        <p role="status" className="text-sm text-success">
          {estado.ok}
        </p>
      )}
      <BotaoPrimario pendente={pendente}>{pendente ? "Abrindo..." : "Abrir"}</BotaoPrimario>
    </form>
  );
}
