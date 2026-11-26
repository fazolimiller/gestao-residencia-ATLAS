import Link from "next/link";
import { AlertTriangle, ArrowRight, CalendarClock, CheckCircle2 } from "lucide-react";
import { formatarData, isoParaBr } from "@/lib/datas";
import { ROTULO_TIPO, type TipoFormulario } from "@/lib/desempenho/formularios";
import { chaveQuadrimestre } from "@/lib/desempenho/notas";
import {
  NUMEROS_QUADRIMESTRE,
  periodoDoQuadrimestre,
  rotuloAnoResidencia,
  rotuloQuadrimestre,
  type NumeroQuadrimestre,
} from "@/lib/desempenho/regras";
import type { RodadaResumo } from "@/lib/desempenho/rodadas-consultas";
import { SeloSituacaoFormulario } from "./selos";
import { AbrirNoCartao, MenuRodada } from "./acoes-cartao";

export type RodadaComProgresso = RodadaResumo & { feitas: number; esperadas: number };

function Progresso({ feitas, esperadas, rotulo }: { feitas: number; esperadas: number; rotulo: string }) {
  const pct = esperadas ? Math.round((feitas / esperadas) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-ink-secondary">
        <span>{rotulo}</span>
        <span className="tabular-nums">
          {feitas} de {esperadas}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={rotulo}
        aria-valuemin={0}
        aria-valuemax={esperadas}
        aria-valuenow={feitas}
        className="h-1.5 overflow-hidden rounded-full bg-bg"
      >
        <div className="h-full rounded-full bg-petrol" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function LinkPrincipal({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-navy px-4 py-2.5 text-sm font-semibold text-navy hover:bg-bg"
    >
      {children}
      <ArrowRight size={16} aria-hidden="true" />
    </Link>
  );
}

/**
 * Os três quadrimestres do ano escolhido, um cartão cada, com a situação da rodada (Avaliação ou
 * Feedback) e uma única ação principal: Abrir, Acompanhar ou Ver resultado. Arquivar e Excluir ficam no
 * menu "Mais ações" do cartão.
 */
export function CartoesQuadrimestres({
  tipo,
  ano,
  rodadas,
  base,
}: {
  tipo: TipoFormulario;
  ano: number;
  rodadas: RodadaComProgresso[];
  base: string;
}) {
  const porNumero = new Map(rodadas.filter((r) => r.anoResidencia === ano).map((r) => [r.numero, r]));
  return (
    <section aria-labelledby={`quadrimestres-${tipo}`}>
      <h2 id={`quadrimestres-${tipo}`} className="mb-3 text-base font-semibold tracking-tight text-navy">
        {ROTULO_TIPO[tipo]} nos quadrimestres de {rotuloAnoResidencia(ano)}
      </h2>
      <ul className="grid gap-4 md:grid-cols-3">
        {NUMEROS_QUADRIMESTRE.map((numero) => (
          <Cartao key={numero} tipo={tipo} ano={ano} numero={numero} rodada={porNumero.get(numero)} base={base} />
        ))}
      </ul>
    </section>
  );
}

function Cartao({
  tipo,
  ano,
  numero,
  rodada,
  base,
}: {
  tipo: TipoFormulario;
  ano: number;
  numero: NumeroQuadrimestre;
  rodada?: RodadaComProgresso;
  base: string;
}) {
  const periodo = periodoDoQuadrimestre(ano, numero);
  const rotulo = `${rotuloQuadrimestre(numero)} de ${rotuloAnoResidencia(ano)}`;
  const idTitulo = `cartao-${tipo}-${ano}-${numero}`;
  const destaque =
    rodada?.situacao === "aberto"
      ? "border-petrol/50 bg-active/30"
      : rodada?.situacao === "prazo_vencido"
        ? "border-warning/50"
        : "border-line";

  return (
    <li>
      <section
        aria-labelledby={idTitulo}
        className={`flex h-full flex-col gap-4 rounded-2xl border bg-surface p-5 shadow-card ${destaque}`}
      >
        <header className="flex items-start justify-between gap-2">
          <div>
            <h3 id={idTitulo} className="font-semibold text-navy">
              {rotuloQuadrimestre(numero)}
            </h3>
            <p className="text-xs text-ink-muted">
              {isoParaBr(periodo.inicio)} a {isoParaBr(periodo.fim)}
            </p>
          </div>
          {rodada && (
            <MenuRodada
              tipo={tipo}
              rodadaId={rodada.id}
              rotuloQuadrimestre={rotulo}
              finalizada={rodada.finalizada}
              arquivada={rodada.arquivadaEm !== null}
            />
          )}
        </header>

        <div className="flex flex-wrap items-center gap-2">
          <SeloSituacaoFormulario situacao={rodada?.situacao ?? "nao_aberto"} />
          {rodada?.arquivadaEm && (
            <span className="rounded-full bg-bg px-2 py-0.5 text-[11px] font-semibold text-ink-secondary">Arquivada</span>
          )}
        </div>

        <div className="flex flex-1 flex-col gap-3 text-sm">
          {!rodada && <p className="text-ink-muted">Ainda não aberta neste quadrimestre.</p>}

          {rodada && !rodada.finalizada && (
            <>
              <p
                className={`flex items-center gap-1.5 text-xs ${
                  rodada.situacao === "prazo_vencido" ? "font-semibold text-warning" : "text-ink-secondary"
                }`}
              >
                {rodada.situacao === "prazo_vencido" ? (
                  <AlertTriangle size={14} aria-hidden="true" />
                ) : (
                  <CalendarClock size={14} aria-hidden="true" />
                )}
                {rodada.situacao === "prazo_vencido" ? "Prazo vencido em " : "Prazo: "}
                {isoParaBr(rodada.prazo)}
              </p>
              <Progresso feitas={rodada.feitas} esperadas={rodada.esperadas} rotulo="Respostas" />
            </>
          )}

          {rodada?.finalizada && (
            <>
              <Progresso feitas={rodada.feitas} esperadas={rodada.esperadas} rotulo="Respostas recebidas" />
              {tipo === "EVALUATION" &&
                (rodada.notasPublicadasEm ? (
                  <p className="flex items-center gap-1.5 text-xs text-success">
                    <CheckCircle2 size={14} aria-hidden="true" />
                    Notas publicadas em {formatarData(rodada.notasPublicadasEm)}
                  </p>
                ) : (
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-warning">
                    <AlertTriangle size={14} aria-hidden="true" />
                    Notas Ético-profissional a publicar
                  </p>
                ))}
              {tipo === "FEEDBACK" && (
                <p className="text-xs text-ink-secondary">
                  {rodada.arquivadaEm ? "Resultado arquivado." : "Cada preceptor já vê o próprio resultado."}
                </p>
              )}
            </>
          )}
        </div>

        <div>
          {!rodada && <AbrirNoCartao tipo={tipo} chave={chaveQuadrimestre(ano, numero)} rotuloQuadrimestre={rotulo} />}
          {rodada && !rodada.finalizada && (
            <LinkPrincipal href={`${base}/${rodada.id}/resultado`}>
              Acompanhar<span className="sr-only"> o {rotulo}</span>
            </LinkPrincipal>
          )}
          {rodada?.finalizada && (
            <LinkPrincipal href={`${base}/${rodada.id}/resultado`}>
              {tipo === "EVALUATION" && !rodada.notasPublicadasEm ? "Conferir e publicar notas" : "Ver resultado"}
              <span className="sr-only"> do {rotulo}</span>
            </LinkPrincipal>
          )}
        </div>
      </section>
    </li>
  );
}

/** Rodadas ainda abertas em outros anos: um aviso com link, em vez de misturá-las nos cartões. */
export function AbertasEmOutrosAnos({
  tipo,
  rodadas,
  ano,
  base,
}: {
  tipo: TipoFormulario;
  rodadas: RodadaResumo[];
  ano: number;
  base: string;
}) {
  const outras = rodadas.filter((r) => !r.finalizada && r.anoResidencia !== ano);
  if (outras.length === 0) return null;
  return (
    <div role="note" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-warning/30 bg-warning/5 px-4 py-3 text-sm">
      <AlertTriangle size={16} className="shrink-0 text-warning" aria-hidden="true" />
      <span className="text-ink">
        {outras.length === 1 ? `1 ${ROTULO_TIPO[tipo]} aberta em outro ano:` : `${outras.length} abertas em outros anos:`}
      </span>
      {outras.map((r) => (
        <Link key={r.id} href={`${base}/${r.id}/resultado`} className="font-medium text-petrol-text hover:underline">
          {rotuloQuadrimestre(r.numero)} · {rotuloAnoResidencia(r.anoResidencia)}
        </Link>
      ))}
    </div>
  );
}

export type ItemParaResponder = {
  rodada: RodadaResumo;
  faltam: number;
  total: number;
  href: string;
};

/** O que a pessoa precisa responder agora (rodadas abertas de que participa). */
export function ParaVoceResponder({ itens, alvo }: { itens: ItemParaResponder[]; alvo: string }) {
  return (
    <section aria-labelledby="para-voce" className="rounded-2xl border border-line bg-surface p-5 shadow-card">
      <h2 id="para-voce" className="text-base font-semibold tracking-tight text-navy">
        Para você responder
      </h2>
      {itens.length === 0 ? (
        <p className="mt-2 text-sm text-ink-muted">Nada aberto para você no momento.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {itens.map(({ rodada, faltam, total, href }) => (
            <li key={rodada.id}>
              <Link
                href={href}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-4 py-3 hover:border-petrol/40 hover:bg-bg"
              >
                <span className="min-w-0">
                  <span className="block font-medium text-navy">
                    {rotuloQuadrimestre(rodada.numero)} · {rotuloAnoResidencia(rodada.anoResidencia)}
                  </span>
                  <span className="block text-xs text-ink-secondary">
                    {rodada.situacao === "prazo_vencido" ? "Prazo vencido em " : "Prazo: "}
                    {isoParaBr(rodada.prazo)} ·{" "}
                    {faltam === 0 ? `você concluiu (${total} ${alvo})` : `faltam ${faltam} de ${total} ${alvo}`}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <SeloSituacaoFormulario situacao={rodada.situacao} />
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-petrol-text">
                    {faltam === 0 ? "Revisar" : "Continuar"}
                    <ArrowRight size={16} aria-hidden="true" />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
