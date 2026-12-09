"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { hrefFiltro, type FiltroJulgamento, type FiltroSituacao } from "@/lib/desempenho/julgamento";

const SITUACOES: { v: FiltroSituacao; rotulo: string }[] = [
  { v: "PENDING", rotulo: "Aguardando" },
  { v: "APPROVED", rotulo: "Aprovadas" },
  { v: "INVALIDATED", rotulo: "Invalidadas" },
  { v: "ALL", rotulo: "Todas" },
];

/**
 * Filtros da lista de respostas do Feedback: situação do julgamento, pessoa do staff avaliada e só as
 * respostas com texto. Ficam na URL, então voltar ou recarregar mantém a escolha.
 */
export function FiltrosJulgamento({
  base,
  filtro,
  contagem,
  staff,
}: {
  base: string;
  filtro: FiltroJulgamento;
  /** Quantas respostas em cada situação (com o filtro de pessoa e de texto aplicados). */
  contagem: Record<FiltroSituacao, number>;
  /** Pessoas do staff com respostas, com quantas aguardam julgamento. */
  staff: { id: string; nome: string; aguardando: number }[];
}) {
  const router = useRouter();
  const ir = (mudar: Partial<FiltroJulgamento>) => router.push(hrefFiltro(base, { ...filtro, ...mudar }), { scroll: false });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <nav aria-label="Situação do julgamento" className="flex flex-wrap gap-1.5 text-[13px]">
        {SITUACOES.map((s) => {
          const ativo = s.v === filtro.situacao;
          return (
            <Link
              key={s.v}
              href={hrefFiltro(base, { ...filtro, situacao: s.v })}
              scroll={false}
              aria-current={ativo ? "page" : undefined}
              className={`rounded-full border px-3 py-1 font-medium ${
                ativo ? "border-navy bg-navy text-white" : "border-line text-ink-secondary hover:bg-bg"
              }`}
            >
              {s.rotulo} <span className="tabular-nums">({contagem[s.v]})</span>
            </Link>
          );
        })}
      </nav>
      <div className="flex flex-wrap items-center gap-3 sm:ml-auto">
        <label className="flex items-center gap-2 text-[13px] text-ink-secondary">
          <span className="sr-only">Pessoa avaliada</span>
          <select
            aria-label="Pessoa avaliada"
            value={filtro.alvo}
            onChange={(e) => ir({ alvo: e.target.value })}
            className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[13px] text-ink"
          >
            <option value="">Todo o staff</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
                {s.aguardando > 0 ? ` (${s.aguardando} aguardando)` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-[13px] text-ink-secondary">
          <input type="checkbox" aria-label="Só com texto" checked={filtro.soTexto} onChange={(e) => ir({ soTexto: e.target.checked })} className="h-4 w-4" />
          Só com texto
        </label>
      </div>
    </div>
  );
}
