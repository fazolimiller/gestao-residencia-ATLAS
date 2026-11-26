import type { Metadata } from "next";
import { CalendarRange, ClipboardCheck, MessageSquareHeart } from "lucide-react";
import { exigirPermissao } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { hojeBrasil, isoParaBr } from "@/lib/datas";
import { obterParametros } from "@/lib/desempenho/consultas";
import {
  anosOferecidos,
  formatarNota,
  NUMEROS_QUADRIMESTRE,
  periodoDoQuadrimestre,
  quadrimestreDaData,
  ROTULO_SITUACAO,
  ROTULO_SITUACAO_FORMULARIO,
  rotuloAnoResidencia,
  rotuloQuadrimestre,
  situacaoDoQuadrimestre,
  type NumeroQuadrimestre,
  type SituacaoFormulario,
  type SituacaoQuadrimestre,
} from "@/lib/desempenho/regras";
import { CabecalhoPagina, Cartao } from "@/components/ui/cabecalho-pagina";
import {
  BotaoCriarQuadrimestre,
  BotaoExcluirQuadrimestre,
  FormularioParametros,
  FormularioQuadrimestre,
} from "./formularios";

export const metadata: Metadata = { title: "Quadrimestres" };

const ESTILO_SITUACAO: Record<SituacaoQuadrimestre, string> = {
  em_andamento: "bg-active text-petrol-text",
  encerrado: "bg-bg text-ink-secondary",
  futuro: "border border-line text-ink-secondary",
};

const ESTILO_FORMULARIO: Record<SituacaoFormulario, { pill: string; ponto: string }> = {
  nao_aberto: { pill: "bg-bg text-ink-secondary", ponto: "bg-ink-muted" },
  aberto: { pill: "bg-success/10 text-success", ponto: "bg-success" },
  prazo_vencido: { pill: "bg-warning/10 text-warning", ponto: "bg-warning" },
  finalizado: { pill: "bg-active text-petrol-text", ponto: "bg-petrol" },
};

function Selo({ situacao }: { situacao: SituacaoQuadrimestre }) {
  return (
    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${ESTILO_SITUACAO[situacao]}`}>
      {ROTULO_SITUACAO[situacao]}
    </span>
  );
}

function SituacaoForm({ situacao }: { situacao: SituacaoFormulario }) {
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

/** Avaliação e Feedback do quadrimestre. Até os passos 3.4 e 3.5, nenhum formulário existe. */
function situacaoDosFormularios(): { avaliacao: SituacaoFormulario; feedback: SituacaoFormulario } {
  return { avaliacao: "nao_aberto", feedback: "nao_aberto" };
}

export default async function ConfiguracoesDesempenho() {
  await exigirPermissao("desempenho.gerenciar");

  const hoje = hojeBrasil();
  const atual = quadrimestreDaData(hoje);
  const [quadrimestres, parametros] = await Promise.all([
    db.academicTerm.findMany({ orderBy: [{ academicYear: "desc" }, { number: "asc" }] }),
    obterParametros(),
  ]);

  const chave = (ano: number, numero: number) => `${ano}-${numero}`;
  const cadastrados = new Map(quadrimestres.map((q) => [chave(q.academicYear, q.number), q]));
  // Anos com algum quadrimestre, mais o ano atual (para mostrar o que falta cadastrar nele).
  const anos = [...new Set([atual.anoInicio, ...quadrimestres.map((q) => q.academicYear)])].sort((a, b) => b - a);

  const registroAtual = cadastrados.get(chave(atual.anoInicio, atual.numero));
  const periodoAtual = periodoDoQuadrimestre(atual.anoInicio, atual.numero);
  const progresso = situacaoDoQuadrimestre(atual.anoInicio, atual.numero, hoje);
  const formsAtual = situacaoDosFormularios();
  const porcentagem = Math.round((progresso.diasDecorridos / progresso.diasTotais) * 100);

  return (
    <>
      <CabecalhoPagina
        titulo="Quadrimestres"
        descricao="O ano da residência vai de março a fevereiro e tem três quadrimestres. Notas, avaliações e feedbacks ficam ligados a cada quadrimestre."
      />

      {/* Quadrimestre atual em destaque */}
      <section
        aria-labelledby="titulo-atual"
        className="mb-6 rounded-2xl border border-petrol/40 bg-surface p-6 shadow-card"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-petrol-text">Quadrimestre atual</p>
            <h2 id="titulo-atual" className="mt-1 text-xl font-semibold tracking-tight text-navy">
              {rotuloQuadrimestre(atual.numero)} · {rotuloAnoResidencia(atual.anoInicio)}
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-secondary">
              <CalendarRange size={16} aria-hidden="true" />
              {isoParaBr(periodoAtual.inicio)} a {isoParaBr(periodoAtual.fim)}
            </p>
          </div>
          {!registroAtual && (
            <div className="flex flex-col items-start gap-1 sm:items-end">
              <p className="text-sm text-warning">Ainda não cadastrado.</p>
              <BotaoCriarQuadrimestre ano={atual.anoInicio} numero={atual.numero} />
            </div>
          )}
        </div>

        <div className="mt-5">
          <div className="mb-1.5 flex justify-between text-xs text-ink-secondary">
            <span>
              {progresso.diasDecorridos} de {progresso.diasTotais} dias
            </span>
            <span>
              {progresso.diasRestantes === 0
                ? "Último dia"
                : `Faltam ${progresso.diasRestantes} ${progresso.diasRestantes === 1 ? "dia" : "dias"}`}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Andamento do quadrimestre"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={porcentagem}
            className="h-2 overflow-hidden rounded-full bg-bg"
          >
            <div className="h-full rounded-full bg-petrol" style={{ width: `${porcentagem}%` }} />
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3">
            <div className="flex items-center gap-3">
              <ClipboardCheck size={20} strokeWidth={1.5} className="shrink-0 text-petrol" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-navy">Avaliação</p>
                <p className="text-xs text-ink-muted">Preceptores e coordenação avaliam os residentes</p>
              </div>
            </div>
            <SituacaoForm situacao={formsAtual.avaliacao} />
          </div>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3">
            <div className="flex items-center gap-3">
              <MessageSquareHeart size={20} strokeWidth={1.5} className="shrink-0 text-petrol" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-navy">Feedback</p>
                <p className="text-xs text-ink-muted">Residentes avaliam o staff</p>
              </div>
            </div>
            <SituacaoForm situacao={formsAtual.feedback} />
          </div>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          {anos.map((ano) => (
            <section
              key={ano}
              aria-labelledby={`ano-${ano}`}
              className="rounded-2xl border border-line bg-surface p-6 shadow-card"
            >
              <h2 id={`ano-${ano}`} className="text-base font-semibold tracking-tight text-navy">
                Ano da residência {rotuloAnoResidencia(ano)}
              </h2>
              <ul className="mt-4 grid gap-3 md:grid-cols-3">
                {NUMEROS_QUADRIMESTRE.map((numero) => (
                  <CartaoQuadrimestre
                    key={numero}
                    ano={ano}
                    numero={numero}
                    id={cadastrados.get(chave(ano, numero))?.id}
                    hoje={hoje}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="flex flex-col gap-6">
          <Cartao titulo="Novo quadrimestre">
            <FormularioQuadrimestre
              anos={anosOferecidos(hoje).map((a) => ({ valor: String(a), rotulo: rotuloAnoResidencia(a) }))}
              anoAtual={String(atual.anoInicio)}
              numeroAtual={String(atual.numero)}
            />
          </Cartao>
          <Cartao titulo="Parâmetros">
            <dl className="mb-4 grid grid-cols-3 gap-2 text-center">
              {[
                { rotulo: "Nota mínima", valor: formatarNota(parametros.notaMinima) },
                { rotulo: "Peso coordenador", valor: `×${parametros.pesoCoordenador}` },
                { rotulo: "Peso preceptor", valor: `×${parametros.pesoPreceptor}` },
              ].map((p) => (
                <div key={p.rotulo} className="rounded-xl bg-bg px-2 py-2.5">
                  <dt className="text-[11px] text-ink-secondary">{p.rotulo}</dt>
                  <dd className="text-lg font-semibold text-navy">{p.valor}</dd>
                </div>
              ))}
            </dl>
            <FormularioParametros iniciais={parametros} />
          </Cartao>
        </div>
      </div>
    </>
  );
}

function CartaoQuadrimestre({
  ano,
  numero,
  id,
  hoje,
}: {
  ano: number;
  numero: NumeroQuadrimestre;
  id?: string;
  hoje: string;
}) {
  const periodo = periodoDoQuadrimestre(ano, numero);
  const rotulo = rotuloQuadrimestre(numero);

  if (!id) {
    return (
      <li className="flex flex-col justify-between gap-3 rounded-xl border border-dashed border-line p-4">
        <div>
          <p className="whitespace-nowrap font-medium text-ink-secondary">{rotulo}</p>
          <p className="text-xs text-ink-muted">
            {isoParaBr(periodo.inicio)} a {isoParaBr(periodo.fim)}
          </p>
          <p className="mt-2 text-xs text-ink-muted">Não cadastrado</p>
        </div>
        <BotaoCriarQuadrimestre ano={ano} numero={numero} />
      </li>
    );
  }

  const { situacao } = situacaoDoQuadrimestre(ano, numero, hoje);
  const forms = situacaoDosFormularios();
  return (
    <li
      className={`flex flex-col gap-3 rounded-xl border p-4 ${
        situacao === "em_andamento" ? "border-petrol/50 bg-active/40" : "border-line"
      }`}
    >
      <div className="flex flex-col items-start gap-1">
        <p className="whitespace-nowrap font-medium text-navy">{rotulo}</p>
        <p className="text-xs text-ink-muted">
          {isoParaBr(periodo.inicio)} a {isoParaBr(periodo.fim)}
        </p>
        <Selo situacao={situacao} />
      </div>
      <dl className="flex flex-col gap-1.5 border-t border-line pt-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <dt className="text-ink-secondary">Avaliação</dt>
          <dd>
            <SituacaoForm situacao={forms.avaliacao} />
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt className="text-ink-secondary">Feedback</dt>
          <dd>
            <SituacaoForm situacao={forms.feedback} />
          </dd>
        </div>
      </dl>
      <div className="mt-auto">
        <BotaoExcluirQuadrimestre id={id} rotulo={`${rotulo} de ${rotuloAnoResidencia(ano)}`} />
      </div>
    </li>
  );
}
