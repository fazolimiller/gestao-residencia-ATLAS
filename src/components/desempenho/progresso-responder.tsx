import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { isoParaBr } from "@/lib/datas";
import type { SituacaoResposta } from "./selos";

const ORDEM: Record<SituacaoResposta, number> = { pendente: 0, respondida: 1, nao_avaliado: 2 };

/** Pendentes primeiro (na ordem original), depois respondidas e não avaliadas. */
export function pendentesPrimeiro<T extends { situacao: SituacaoResposta }>(lista: T[]): T[] {
  return lista
    .map((item, i) => ({ item, i }))
    .sort((a, b) => ORDEM[a.item.situacao] - ORDEM[b.item.situacao] || a.i - b.i)
    .map((x) => x.item);
}

/**
 * Topo da tela de responder (Avaliação e Feedback): quantas a pessoa já respondeu, o prazo e o atalho
 * para o próximo pendente.
 */
export function ProgressoResponder({
  feitas,
  total,
  alvo,
  prazo,
  hoje,
  proximo,
}: {
  feitas: number;
  total: number;
  /** Ex.: "residentes avaliados", "pessoas do staff". */
  alvo: string;
  prazo: string;
  hoje: string;
  proximo: { nome: string; href: string } | null;
}) {
  const dias = Math.round((Date.parse(`${prazo}T00:00:00Z`) - Date.parse(`${hoje}T00:00:00Z`)) / 86_400_000);
  const quando = dias < 0 ? `venceu há ${-dias} dia${dias === -1 ? "" : "s"}` : dias === 0 ? "vence hoje" : `falta${dias === 1 ? "" : "m"} ${dias} dia${dias === 1 ? "" : "s"}`;
  return (
    <section
      aria-label="Seu progresso"
      className="mb-5 flex max-w-3xl flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface px-5 py-4 shadow-card"
    >
      <div className="min-w-0">
        <p className="text-2xl font-semibold tabular-nums tracking-tight text-navy">
          {feitas} de {total}
        </p>
        <p className="text-[13px] text-ink-secondary">
          {alvo} · prazo {isoParaBr(prazo)} ({quando})
        </p>
        <div
          role="progressbar"
          aria-label={`Respondidas: ${feitas} de ${total}`}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={feitas}
          className="mt-2 h-1.5 w-72 max-w-full overflow-hidden rounded-full bg-bg"
        >
          <div className="h-full rounded-full bg-petrol" style={{ width: `${total ? (feitas / total) * 100 : 0}%` }} />
        </div>
      </div>
      {proximo ? (
        <div className="flex flex-col items-start gap-1 sm:items-end">
          <Link href={proximo.href} className="inline-flex items-center gap-1.5 rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy/90">
            Próximo pendente
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <span className="text-xs text-ink-muted">{proximo.nome}</span>
        </div>
      ) : (
        <p className="text-sm font-medium text-success">Você concluiu todas. Ainda dá para revisar enquanto a rodada estiver aberta.</p>
      )}
    </section>
  );
}
