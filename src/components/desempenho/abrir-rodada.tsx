"use client";

import { useFormulario } from "@/lib/use-formulario";
import { abrirRodada } from "@/server/rodadas-acoes";
import { ROTULO_TIPO, type TipoFormulario } from "@/lib/desempenho/formularios";
import { BotaoPrimario, Campo, CampoSelect, Erro } from "@/components/ui/campos";

/**
 * Abre a Avaliação ou o Feedback de um quadrimestre, com prazo para responder. Quando não sobra
 * quadrimestre no ano, mostra o aviso no lugar do formulário, mas mantém a confirmação da última
 * abertura visível.
 */
export function FormularioAbrirRodada({
  tipo,
  opcoes,
}: {
  tipo: TipoFormulario;
  opcoes: { valor: string; rotulo: string }[];
}) {
  const [estado, enviar, pendente] = useFormulario(abrirRodada.bind(null, tipo), {});
  const sucesso = estado.ok && (
    <p role="status" className="text-sm text-success">
      {estado.ok}
    </p>
  );

  if (opcoes.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        {sucesso}
        <p className="text-ink-muted">
          Os três quadrimestres deste ano já têm {ROTULO_TIPO[tipo]} {tipo === "FEEDBACK" ? "aberto" : "aberta"}.
          Escolha outro ano acima para abrir mais.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3" key={estado.ok ?? "abrir"}>
      <CampoSelect rotulo="Quadrimestre" id="quadrimestre" opcoes={opcoes} />
      <Campo rotulo="Prazo para responder" id="prazo" type="date" required />
      <p className="-mt-1 text-xs text-ink-muted">
        Usa a versão do formulário em uso hoje. Depois do prazo, a rodada continua aberta até todos responderem ou
        até a coordenação finalizar.
      </p>
      <Erro mensagem={estado.erro} />
      {sucesso}
      <BotaoPrimario pendente={pendente}>{pendente ? "Abrindo..." : "Abrir"}</BotaoPrimario>
    </form>
  );
}
