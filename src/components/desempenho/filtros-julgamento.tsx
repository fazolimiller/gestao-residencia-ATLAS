"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleDashed, ListFilter, XCircle } from "lucide-react";
import { hrefFiltro, type FiltroJulgamento, type FiltroSituacao, type FiltroTexto } from "@/lib/desempenho/julgamento";

const SITUACOES: { v: FiltroSituacao; rotulo: string; Icone?: typeof CheckCircle2 }[] = [
  { v: "PENDING", rotulo: "Aguardando", Icone: CircleDashed },
  { v: "APPROVED", rotulo: "Aprovadas", Icone: CheckCircle2 },
  { v: "INVALIDATED", rotulo: "Invalidadas", Icone: XCircle },
  { v: "ALL", rotulo: "Todas" },
];

const TEXTOS: { v: FiltroTexto; rotulo: string }[] = [
  { v: "", rotulo: "Com e sem texto" },
  { v: "com", rotulo: "Só com texto" },
  { v: "sem", rotulo: "Só sem texto" },
];

type Pessoa = { id: string; nome: string; aguardando: number };

const SELECT = "rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[13px] text-ink focus-visible:outline-2 focus-visible:outline-navy";

/**
 * Filtros da lista de respostas: situação do julgamento, pessoa avaliada, quem avaliou (só na
 * Avaliação; o Feedback é anônimo) e texto escrito. Ficam na URL, então voltar ou recarregar mantém a
 * escolha.
 */
export function FiltrosJulgamento({
  base,
  filtro,
  contagem,
  pessoas,
  rotuloPessoa,
  todasPessoas,
  autores,
}: {
  base: string;
  filtro: FiltroJulgamento;
  /** Quantas respostas em cada situação (com os demais filtros aplicados). */
  contagem: Record<FiltroSituacao, number>;
  /** Pessoas avaliadas com respostas, com quantas aguardam julgamento. */
  pessoas: Pessoa[];
  /** "Pessoa avaliada" ou "Residente". */
  rotuloPessoa: string;
  /** Opção "todos" da lista de pessoas ("Todo o staff", "Todos os residentes"). */
  todasPessoas: string;
  /** Só na Avaliação: quem avaliou. */
  autores?: Pessoa[];
}) {
  const router = useRouter();
  const ir = (mudar: Partial<FiltroJulgamento>) => router.push(hrefFiltro(base, { ...filtro, ...mudar }), { scroll: false });
  const algumFiltro = filtro.alvo || filtro.autor || filtro.texto;

  return (
    <div className="flex flex-col gap-3">
      <nav aria-label="Situação do julgamento" className="flex flex-wrap gap-1.5 text-[13px]">
        {SITUACOES.map((s) => {
          const ativo = s.v === filtro.situacao;
          return (
            <Link
              key={s.v}
              href={hrefFiltro(base, { ...filtro, situacao: s.v })}
              scroll={false}
              aria-current={ativo ? "page" : undefined}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-medium transition-colors ${
                ativo ? "border-navy bg-navy text-white" : "border-line text-ink-secondary hover:border-navy/40 hover:bg-bg"
              }`}
            >
              {s.Icone && <s.Icone size={14} aria-hidden="true" />}
              {s.rotulo}
              <span className="sr-only"> ({contagem[s.v]})</span>
              <span
                aria-hidden="true"
                className={`rounded-full px-1.5 text-[11px] tabular-nums ${
                  ativo ? "bg-white/20 text-white" : s.v === "PENDING" && contagem[s.v] > 0 ? "bg-warning/10 text-warning" : "bg-bg"
                }`}
              >
                {contagem[s.v]}
              </span>
            </Link>
          );
        })}
      </nav>
      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-bg px-3 py-2">
        <ListFilter size={15} className="text-ink-muted" aria-hidden="true" />
        <select aria-label={rotuloPessoa} value={filtro.alvo} onChange={(e) => ir({ alvo: e.target.value })} className={SELECT}>
          <option value="">{todasPessoas}</option>
          {pessoas.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nome}
              {s.aguardando > 0 ? ` (${s.aguardando} aguardando)` : ""}
            </option>
          ))}
        </select>
        {autores && (
          <select aria-label="Quem avaliou" value={filtro.autor} onChange={(e) => ir({ autor: e.target.value })} className={SELECT}>
            <option value="">Todos os avaliadores</option>
            {autores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
                {s.aguardando > 0 ? ` (${s.aguardando} aguardando)` : ""}
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Texto escrito"
          value={filtro.texto}
          onChange={(e) => ir({ texto: e.target.value as FiltroTexto })}
          className={SELECT}
        >
          {TEXTOS.map((t) => (
            <option key={t.v} value={t.v}>
              {t.rotulo}
            </option>
          ))}
        </select>
        {algumFiltro && (
          <Link
            href={hrefFiltro(base, { situacao: filtro.situacao, alvo: "", autor: "", texto: "" })}
            scroll={false}
            className="ml-auto rounded-lg px-2 py-1 text-xs font-medium text-ink-secondary underline-offset-2 hover:text-navy hover:underline"
          >
            Limpar filtros
          </Link>
        )}
      </div>
    </div>
  );
}
