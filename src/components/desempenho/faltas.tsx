import Link from "next/link";
import { Clock, Plus, UserX } from "lucide-react";
import { Segmentado } from "@/components/ui/segmentado";
import { formatarDiaCalendario } from "@/lib/datas";
import {
  formatarDuracao,
  minutosParaHora,
  ROTULO_SITUACAO_REGISTRO,
  ROTULO_TIPO,
  type SituacaoRegistro,
  type TipoRegistro,
} from "@/lib/desempenho/faltas";

export const BASE_FALTAS = "/desempenho/faltas-atrasos";

const ESTILO_SITUACAO: Record<SituacaoRegistro, string> = {
  PENDING: "bg-warning/10 text-warning",
  ACCEPTED: "bg-success/10 text-success",
  REJECTED: "bg-danger/10 text-danger",
  CANCELLED: "bg-bg text-ink-secondary",
};

/** Situação do registro (o texto vai junto da cor). */
export function SeloSituacaoRegistro({ situacao }: { situacao: SituacaoRegistro }) {
  return (
    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${ESTILO_SITUACAO[situacao]}`}>
      {ROTULO_SITUACAO_REGISTRO[situacao]}
    </span>
  );
}

/** Justificada (só registro) ou injustificada (conta no quadro). */
export function SeloJustificativa({ justificada, tipo }: { justificada: boolean; tipo: TipoRegistro }) {
  const fem = tipo === "ABSENCE";
  return justificada ? (
    <span className="whitespace-nowrap rounded-full bg-bg px-2 py-0.5 text-[11px] font-semibold text-ink-secondary ring-1 ring-inset ring-line">
      {fem ? "Justificada" : "Justificado"} · não conta
    </span>
  ) : (
    <span className="whitespace-nowrap rounded-full bg-danger/10 px-2 py-0.5 text-[11px] font-semibold text-danger">
      {fem ? "Injustificada" : "Injustificado"}
    </span>
  );
}

/** Ícone e nome do tipo (falta ou atraso). */
export function TipoRegistroRotulo({ tipo }: { tipo: TipoRegistro }) {
  const Icone = tipo === "ABSENCE" ? UserX : Clock;
  return (
    <span className="inline-flex items-center gap-1.5 font-medium text-ink">
      <Icone size={15} strokeWidth={1.75} className={tipo === "ABSENCE" ? "text-danger" : "text-warning"} aria-hidden="true" />
      {ROTULO_TIPO[tipo]}
    </span>
  );
}

/** "07:00 → 07:35 (35 min)" no atraso; nada na falta. */
export function HorariosAtraso({
  previsto,
  chegada,
  atraso,
}: {
  previsto: number | null;
  chegada: number | null;
  atraso: number | null;
}) {
  if (previsto === null || chegada === null || atraso === null) return null;
  return (
    <span className="whitespace-nowrap tabular-nums text-ink-secondary">
      {minutosParaHora(previsto)} <span aria-label="chegou às">→</span> {minutosParaHora(chegada)}
      <span className="ml-1.5 font-semibold text-warning">+{formatarDuracao(atraso)}</span>
    </span>
  );
}

export const dataDoRegistro = (d: Date) => formatarDiaCalendario(d);

/** Abas do módulo: Histórico (quadro), Apreciação (coordenação) e Registros. */
export function AbasFaltas({
  atual,
  coordenacao,
  pendentes,
}: {
  atual: "historico" | "apreciacao" | "registros";
  coordenacao: boolean;
  pendentes: number;
}) {
  const opcoes = [
    { chave: "historico", href: BASE_FALTAS, rotulo: "Histórico", ativo: atual === "historico" },
    ...(coordenacao
      ? [
          {
            chave: "apreciacao",
            href: `${BASE_FALTAS}/apreciacao`,
            ativo: atual === "apreciacao",
            rotulo: (
              <span className="inline-flex items-center gap-1.5">
                Apreciação
                {pendentes > 0 && (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-warning px-1 text-[11px] font-bold text-white">
                    {pendentes}
                    <span className="sr-only"> aguardando</span>
                  </span>
                )}
              </span>
            ),
          },
        ]
      : []),
    { chave: "registros", href: `${BASE_FALTAS}/registros`, rotulo: coordenacao ? "Registros" : "Meus registros", ativo: atual === "registros" },
  ];
  return <Segmentado rotulo="Seções de Faltas e Atrasos" opcoes={opcoes} className="mb-6" />;
}

export function BotaoRegistrar() {
  return (
    <Link
      href={`${BASE_FALTAS}/novo`}
      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-card hover:bg-navy/90"
    >
      <Plus size={16} aria-hidden="true" />
      Registrar falta ou atraso
    </Link>
  );
}
