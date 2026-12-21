import Link from "next/link";
import { AlertTriangle, ArrowRight, CalendarClock, CheckCircle2 } from "lucide-react";
import { diasAte, formatarData, isoParaBr, textoPrazo } from "@/lib/datas";
import { ROTULO_TIPO, type TipoFormulario } from "@/lib/desempenho/formularios";
import {
  chavePeriodo,
  intervaloDoPeriodo,
  nomeDoPeriodo,
  numerosDoPeriodo,
  rotuloAnoResidencia,
  rotuloPeriodo,
} from "@/lib/desempenho/regras";
import type { RodadaResumo } from "@/lib/desempenho/rodadas-consultas";
import { SeloSituacaoFormulario } from "./selos";
import { AbrirNoCartao, MenuRodada } from "./acoes-cartao";

export type RodadaComProgresso = RodadaResumo & {
  feitas: number;
  esperadas: number;
  /** Só na Avaliação (no Feedback, anônimo, nunca há nomes): quem ainda não terminou e quanto falta. */
  pendentes?: { nome: string; faltam: number; voce: boolean }[];
  /** Só para a coordenação: respostas que ainda aguardam o julgamento dela. */
  aguardando?: number;
};

/** Rótulos dos períodos na faixa do ano. */
const ROTULOS_FAIXA: Record<TipoFormulario, string[]> = {
  EVALUATION: ["1º · mar a jun", "2º · jul a out", "3º · nov a fev"],
  FEEDBACK: ["1º · mar a ago", "2º · set a fev"],
};

const COLUNAS: Record<TipoFormulario, string> = {
  EVALUATION: "grid-cols-3",
  FEEDBACK: "grid-cols-2",
};

/**
 * Faixa do ano da residência (março a fevereiro) com os períodos (três quadrimestres na Avaliação, dois
 * semestres no Feedback) e a marca de hoje, quando hoje cai dentro do ano mostrado.
 */
function FaixaDoAno({ tipo, ano, hoje }: { tipo: TipoFormulario; ano: number; hoje: string }) {
  const inicio = Date.parse(`${ano}-03-01T00:00:00Z`);
  const fim = Date.parse(`${ano + 1}-03-01T00:00:00Z`);
  const agora = Date.parse(`${hoje}T00:00:00Z`);
  const dentro = agora >= inicio && agora < fim;
  const pos = ((agora - inicio) / (fim - inicio)) * 100;
  const MESES = ["mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez", "jan", "fev"];
  return (
    <div aria-hidden="true" className="mb-4 rounded-2xl border border-line bg-surface px-5 pb-3 pt-6 shadow-card">
      <div className={`relative grid gap-1 ${COLUNAS[tipo]}`}>
        {numerosDoPeriodo(tipo).map((n, i) => {
          const periodo = intervaloDoPeriodo(tipo, ano, n);
          const atual = dentro && hoje >= periodo.inicio && hoje <= periodo.fim;
          const passado = hoje > periodo.fim;
          return (
            <div
              key={n}
              className={`flex h-8 items-center rounded-lg px-3 text-xs font-semibold ${
                atual ? "bg-petrol text-white" : passado ? "bg-bg text-ink-muted" : "border border-dashed border-ink-muted/40 text-ink-muted"
              }`}
            >
              {ROTULOS_FAIXA[tipo][i]}
              {atual && " · agora"}
            </div>
          );
        })}
        {dentro && (
          <span className="absolute inset-y-0" style={{ left: `${pos}%` }}>
            <span className="absolute -top-2.5 h-2 w-0.5 -translate-x-1/2 bg-danger" />
            <span className="absolute -bottom-2.5 h-2 w-0.5 -translate-x-1/2 bg-danger" />
            <span className="absolute -top-5 -translate-x-1/2 text-[10px] font-bold text-danger">hoje</span>
          </span>
        )}
      </div>
      <div className="mt-1.5 grid grid-cols-12 text-[10.5px] uppercase text-ink-muted">
        {MESES.map((m) => (
          <span key={m}>{m}</span>
        ))}
      </div>
    </div>
  );
}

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
 * Os períodos do ano escolhido (quadrimestres na Avaliação, semestres no Feedback), um cartão cada,
 * com a situação da rodada e uma única ação principal: Abrir, Acompanhar ou Ver resultado. Arquivar e
 * Excluir ficam no menu "Mais ações" do cartão.
 */
export function CartoesPeriodos({
  tipo,
  ano,
  rodadas,
  base,
  hoje,
}: {
  tipo: TipoFormulario;
  ano: number;
  rodadas: RodadaComProgresso[];
  base: string;
  /** aaaa-mm-dd: marca hoje na faixa do ano e destaca o quadrimestre atual. */
  hoje: string;
}) {
  const porNumero = new Map(rodadas.filter((r) => r.anoResidencia === ano).map((r) => [r.numero, r]));
  return (
    <section aria-labelledby={`periodos-${tipo}`}>
      <h2 id={`periodos-${tipo}`} className="mb-3 text-base font-semibold tracking-tight text-navy">
        {ROTULO_TIPO[tipo]} nos {nomeDoPeriodo(tipo)}s de {rotuloAnoResidencia(ano)}
      </h2>
      <FaixaDoAno tipo={tipo} ano={ano} hoje={hoje} />
      <ul className={`grid gap-4 ${tipo === "EVALUATION" ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
        {numerosDoPeriodo(tipo).map((numero) => (
          <CartaoRodada key={numero} tipo={tipo} ano={ano} numero={numero} rodada={porNumero.get(numero)} base={base} hoje={hoje} />
        ))}
      </ul>
    </section>
  );
}

function CartaoRodada({
  tipo,
  ano,
  numero,
  rodada,
  base,
  hoje,
}: {
  tipo: TipoFormulario;
  ano: number;
  numero: number;
  rodada?: RodadaComProgresso;
  base: string;
  hoje: string;
}) {
  const periodo = intervaloDoPeriodo(tipo, ano, numero);
  const atual = hoje >= periodo.inicio && hoje <= periodo.fim;
  const rotulo = `${rotuloPeriodo(tipo, numero)} de ${rotuloAnoResidencia(ano)}`;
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
        className={`flex h-full flex-col gap-4 rounded-2xl border bg-surface p-5 shadow-card ${destaque} ${
          atual ? "shadow-[inset_0_3px_0_var(--atlas-petrol)]" : ""
        }`}
      >
        <header className="flex items-start justify-between gap-2">
          <div>
            <h3 id={idTitulo} className="font-semibold text-navy">
              {rotuloPeriodo(tipo, numero)}
            </h3>
            <p className="text-xs text-ink-muted">
              {isoParaBr(periodo.inicio)} a {isoParaBr(periodo.fim)}
              {atual && <span className="font-semibold text-petrol-text"> · {nomeDoPeriodo(tipo)} atual</span>}
            </p>
          </div>
          {rodada && (
            <MenuRodada
              tipo={tipo}
              rodadaId={rodada.id}
              rotuloPeriodo={rotulo}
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
          {!rodada && <p className="text-ink-muted">Ainda não aberta neste {nomeDoPeriodo(tipo)}.</p>}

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
              {rodada.aguardando !== undefined && rodada.aguardando > 0 && (
                <p className="flex items-center gap-1.5 text-xs font-semibold text-warning">
                  <AlertTriangle size={14} aria-hidden="true" />
                  {rodada.aguardando === 1 ? "1 resposta aguarda julgamento" : `${rodada.aguardando} respostas aguardam julgamento`}
                </p>
              )}
              {rodada.pendentes && rodada.pendentes.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs text-ink-muted">Ainda não terminaram</p>
                  <ul className="flex flex-col gap-1 text-[13px]">
                    {rodada.pendentes.slice(0, 5).map((pd) => (
                      <li key={pd.nome} className="flex justify-between gap-2">
                        <span className="truncate text-ink">
                          {pd.nome}
                          {pd.voce && <span className="text-ink-muted"> (você)</span>}
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums text-warning">faltam {pd.faltam}</span>
                      </li>
                    ))}
                    {rodada.pendentes.length > 5 && (
                      <li className="text-xs text-ink-muted">e mais {rodada.pendentes.length - 5}</li>
                    )}
                  </ul>
                </div>
              )}
            </>
          )}

          {rodada?.finalizada && (
            <>
              <Progresso feitas={rodada.feitas} esperadas={rodada.esperadas} rotulo="Respostas recebidas" />
              {rodada.aguardando !== undefined && rodada.aguardando > 0 && (
                <p className="flex items-center gap-1.5 text-xs font-semibold text-warning">
                  <AlertTriangle size={14} aria-hidden="true" />
                  {rodada.aguardando === 1 ? "1 avaliação aguarda julgamento" : `${rodada.aguardando} avaliações aguardam julgamento`}
                </p>
              )}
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
          {!rodada && <AbrirNoCartao tipo={tipo} chave={chavePeriodo(ano, numero)} rotuloPeriodo={rotulo} />}
          {rodada && !rodada.finalizada && (
            <LinkPrincipal href={`${base}/${rodada.id}/resultado`}>
              Acompanhar e julgar
              <span className="sr-only"> o {rotulo}</span>
            </LinkPrincipal>
          )}
          {rodada?.finalizada && (
            <LinkPrincipal href={`${base}/${rodada.id}/resultado`}>
              {tipo === "EVALUATION" && !rodada.notasPublicadasEm
                ? rodada.aguardando
                  ? "Julgar e publicar notas"
                  : "Conferir e publicar notas"
                : "Ver resultado"}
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
          {r.rotuloPeriodo} · {rotuloAnoResidencia(r.anoResidencia)}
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
export function ParaVoceResponder({ itens, alvo, hoje }: { itens: ItemParaResponder[]; alvo: string; hoje: string }) {
  const pendentes = itens.some((i) => i.faltam > 0);
  return (
    <section
      aria-labelledby="para-voce"
      className={`rounded-2xl border p-5 shadow-card ${
        pendentes ? "border-petrol/45 bg-gradient-to-r from-active to-surface to-60%" : "border-line bg-surface"
      }`}
    >
      <h2 id="para-voce" className="text-base font-semibold tracking-tight text-navy">
        Para você responder
      </h2>
      {itens.length === 0 ? (
        <p className="mt-2 text-sm text-ink-muted">Nada aberto para você no momento.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {itens.map(({ rodada, faltam, total, href }) => {
            const feitas = total - faltam;
            const vencido = rodada.situacao === "prazo_vencido";
            return (
              <li key={rodada.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-navy">
                    {rodada.rotuloPeriodo} · {rotuloAnoResidencia(rodada.anoResidencia)}
                  </p>
                  <p className="text-[13px] text-ink-secondary">
                    {faltam === 0 ? (
                      <>Você concluiu ({total} {alvo}); ainda pode revisar.</>
                    ) : (
                      <>
                        Você respondeu <b className="text-navy">{feitas} de {total}</b> {alvo}.
                      </>
                    )}{" "}
                    Prazo {isoParaBr(rodada.prazo)} ·{" "}
                    <span className={`font-semibold ${vencido ? "text-danger" : "text-warning"}`}>{textoPrazo(diasAte(hoje, rodada.prazo)).texto}</span>
                  </p>
                  <div
                    role="progressbar"
                    aria-label={`Respondidas: ${feitas} de ${total}`}
                    aria-valuemin={0}
                    aria-valuemax={total}
                    aria-valuenow={feitas}
                    className="mt-2 h-1.5 max-w-sm overflow-hidden rounded-full bg-navy/10"
                  >
                    <div className="h-full rounded-full bg-petrol" style={{ width: `${total ? (feitas / total) * 100 : 0}%` }} />
                  </div>
                </div>
                <Link
                  href={href}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold ${
                    faltam === 0 ? "border border-navy text-navy hover:bg-bg" : "bg-navy text-white hover:bg-navy/90"
                  }`}
                >
                  {faltam === 0 ? "Revisar" : "Continuar"}
                  <span className="sr-only">
                    {" "}
                    {rodada.rotuloPeriodo} · {rotuloAnoResidencia(rodada.anoResidencia)}
                  </span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
