import { ROTULO_SITUACAO_FORMULARIO, type SituacaoFormulario } from "@/lib/desempenho/regras";

const ESTILO_FORMULARIO: Record<SituacaoFormulario, { pill: string; ponto: string }> = {
  nao_aberto: { pill: "bg-bg text-ink-secondary", ponto: "bg-ink-muted" },
  aberto: { pill: "bg-success/10 text-success", ponto: "bg-success" },
  prazo_vencido: { pill: "bg-warning/10 text-warning", ponto: "bg-warning" },
  finalizado: { pill: "bg-active text-petrol-text", ponto: "bg-petrol" },
};

/** Selo da situação de uma rodada (Avaliação ou Feedback): Não aberto, Aberto, Prazo vencido, Finalizado. */
export function SeloSituacaoFormulario({ situacao }: { situacao: SituacaoFormulario }) {
  const estilo = ESTILO_FORMULARIO[situacao];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${estilo.pill}`}
    >
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${estilo.ponto}`} />
      {ROTULO_SITUACAO_FORMULARIO[situacao]}
    </span>
  );
}

/** "mantida": a Avaliação usou "Manter" (a média da avaliação anterior, sem responder o formulário). */
export type SituacaoResposta = "pendente" | "respondida" | "mantida" | "nao_avaliado";

const ESTILO_RESPOSTA: Record<SituacaoResposta, { rotulo: string; classe: string }> = {
  pendente: { rotulo: "Pendente", classe: "bg-warning/10 text-warning" },
  respondida: { rotulo: "Avaliado", classe: "bg-success/10 text-success" },
  mantida: { rotulo: "Média mantida", classe: "bg-active text-petrol-text" },
  nao_avaliado: { rotulo: "Não avaliado", classe: "bg-bg text-ink-secondary" },
};

export function SeloResposta({ situacao }: { situacao: SituacaoResposta }) {
  const e = ESTILO_RESPOSTA[situacao];
  return (
    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${e.classe}`}>{e.rotulo}</span>
  );
}
