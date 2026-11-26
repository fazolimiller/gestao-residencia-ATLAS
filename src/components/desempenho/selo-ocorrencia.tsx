import { ROTULO_SITUACAO_OCORRENCIA, type SituacaoOcorrencia } from "@/lib/ocorrencias/regras";

const ESTILO: Record<SituacaoOcorrencia, string> = {
  OPEN: "bg-warning/10 text-warning",
  ANSWERED: "bg-success/10 text-success",
  CANCELLED: "bg-bg text-ink-secondary",
};

export function SeloOcorrencia({ situacao }: { situacao: SituacaoOcorrencia }) {
  return (
    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${ESTILO[situacao]}`}>
      {ROTULO_SITUACAO_OCORRENCIA[situacao]}
    </span>
  );
}
