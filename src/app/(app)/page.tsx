import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { lerDiaNoServico, podeIrPara } from "@/lib/dia-no-servico";
import { CORES_SERVICO } from "@/lib/escala/cores";
import { exigirUsuario } from "@/lib/auth/sessao";
import { editorDaEscala } from "@/lib/escala/editor-servidor";
import { podeFazer } from "@/lib/rbac/permissoes";
import { db } from "@/lib/db";
import { carregarAvisos } from "@/lib/avisos-servidor";
import { prazosProximos, prazosVencidos } from "@/lib/cientifico/servidor";
import { ddmm, hojeBrasil, isoParaBr, nomeDoDiaCompleto, SEMANA_CURTA } from "@/lib/datas";
import { pendenciasDesempenho } from "@/lib/desempenho/pendencias";
import { contarPendentesFaltas } from "@/lib/desempenho/faltas-consultas";
import { calcularAlertasDoMes, diaIso, limitesDoMes, paraDate } from "@/lib/escala/servico";
import { diaDaSemanaNumero, somarDias } from "@/lib/escala/regras";
import { nomeDoMes, TURNO_ESCALADO } from "@/lib/escala/descricao";
import {
  estagiosDoAno,
  hojeNoServico,
  estagiosAgora,
  rascunhosDoMes,
  semanaDoResidente,
  type PessoaEscala,
  type PeriodoLinha,
} from "@/lib/inicio";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { PainelAvisos } from "@/components/avisos/painel-avisos";
import { EtiquetaAno } from "@/components/escala/etiqueta-ano";
import { nomeCurto } from "@/lib/nome-curto";
import { AvisoInstalar } from "@/components/layout/aviso-instalar";

const SEMANA = SEMANA_CURTA;

const dataBr = isoParaBr;
const diaMes = ddmm;

type Pendencia = { href: string; titulo: string; texto: string; numero: string; legenda: string; nivel: "critico" | "atencao" | "neutro" };

const COR_NIVEL = { critico: "bg-danger", atencao: "bg-warning", neutro: "bg-line" } as const;
const TEXTO_NIVEL = { critico: "text-danger", atencao: "text-warning", neutro: "text-navy" } as const;

/**
 * Início: o essencial do dia. Para todos, quem está em cada lugar hoje, os estágios do mês e o que
 * precisa de ação. O residente vê também a própria escala (antes) e a semana (depois). Avisos e
 * prazos ficam no painel da direita.
 */
export default async function Inicio({ searchParams }: PageProps<"/">) {
  const { acesso, dia: diaPedido } = await searchParams;
  const usuario = await exigirUsuario();
  if (usuario.perfil === "GRADUATE") return <InicioEgresso nome={usuario.nome} />;
  const coordenacao = podeFazer(usuario.perfil, "escala.gerenciar");
  const ehResidente = podeFazer(usuario.perfil, "folga.pedir");
  const decideFolgas = podeFazer(usuario.perfil, "folga.decidir");
  const responderOcorrencias = podeFazer(usuario.perfil, "ocorrencia.responder");
  const apreciarFaltas = podeFazer(usuario.perfil, "faltas.apreciar");

  const hoje = hojeBrasil();
  // Dia mostrado em "Hoje no serviço" (setas do cartão); o resto do Início é sempre de hoje.
  const diaNoServico = lerDiaNoServico(diaPedido, hoje);
  const mesAtual = hoje.slice(0, 7);

  const [avisos, prazosCientifico, proximosCientifico, desempenho, pedidosPendentes, ocorrenciasAbertas, faltasPendentes] = await Promise.all([
    carregarAvisos(usuario),
    prazosVencidos(usuario.id, usuario.perfil),
    prazosProximos(usuario.id, usuario.perfil),
    pendenciasDesempenho(usuario.id, usuario.perfil, hoje),
    decideFolgas
      ? db.leaveRequest.count({ where: { origin: "REQUESTED", status: "PENDING" } })
      : db.leaveRequest.count({ where: { residentId: usuario.id, origin: "REQUESTED", status: "PENDING" } }),
    responderOcorrencias ? db.occurrence.count({ where: { status: "OPEN" } }) : Promise.resolve(0),
    apreciarFaltas ? contarPendentesFaltas() : Promise.resolve(0),
  ]);
  // Avaliação e Feedback: prazo vencido junto dos prazos vencidos; em aberto junto dos próximos.
  const prazos = [...desempenho.vencidas, ...prazosCientifico];
  const proximos = [...desempenho.abertas, ...proximosCientifico];

  const primeiroNome = usuario.nome.split(" ")[0];
  const dataHoje = `${nomeDoDiaCompleto(diaDaSemanaNumero(hoje)).replace(/^./, (c) => c.toUpperCase())}, ${dataBr(hoje)}`;

  // Pendências: só o que pede ação de quem está vendo.
  const pendencias: Pendencia[] = [];
  // Os alertas da escala vão para quem edita: a coordenação e o residente liberado (este só vê o publicado).
  const editaEscala = coordenacao || (ehResidente && (await editorDaEscala(usuario)).liberado);
  if (editaEscala) {
    const alertas = await calcularAlertasDoMes(mesAtual, { somentePublicado: !coordenacao });
    if (alertas.length > 0) {
      const faltas = new Set(alertas.filter((a) => a.codigo === "FALTA_COBERTURA").map((a) => a.data)).size;
      pendencias.push({
        href: `/escalas/mes?mes=${mesAtual}`,
        titulo: `Escala de ${nomeDoMes(mesAtual).split(" ")[0]} com alertas`,
        texto: faltas > 0 ? `${faltas} dia(s) com falta de residente na escala diária` : "Conflitos de escala para revisar",
        numero: String(alertas.length),
        legenda: alertas.length === 1 ? "alerta" : "alertas",
        nivel: "critico",
      });
    }
    // Escala do mês atual ainda não publicada (ou com rascunhos): também para quem edita.
    const rascunhoDoMes = await rascunhosDoMes(limitesDoMes(mesAtual).inicio, limitesDoMes(mesAtual).fim);
    if (rascunhoDoMes.rascunhos > 0 || rascunhoDoMes.diasComEscala === 0) {
      pendencias.push({
        href: `/escalas/mes?mes=${mesAtual}`,
        titulo: `Escala de ${nomeDoMes(mesAtual).split(" ")[0]} não publicada`,
        texto:
          rascunhoDoMes.diasComEscala === 0
            ? "Nenhum dia escalado ainda"
            : `${rascunhoDoMes.rascunhos} item(ns) em rascunho, aguardando publicação`,
        numero: String(rascunhoDoMes.diasComEscala),
        legenda: `de ${rascunhoDoMes.totalDias} dias`,
        nivel: "neutro",
      });
    }
  }
  if (decideFolgas && pedidosPendentes > 0) {
    pendencias.push({
      href: "/escalas/folgas",
      titulo: "Pedidos de folga",
      texto: `${pedidosPendentes} pedido${pedidosPendentes > 1 ? "s" : ""} aguardando decisão`,
      numero: String(pedidosPendentes),
      legenda: "aguardando",
      nivel: "atencao",
    });
  }
  if (ehResidente && pedidosPendentes > 0) {
    pendencias.push({
      href: "/escalas/folgas",
      titulo: "Seus pedidos de folga",
      texto: `${pedidosPendentes} pedido${pedidosPendentes > 1 ? "s" : ""} em análise pela coordenação`,
      numero: String(pedidosPendentes),
      legenda: "em análise",
      nivel: "neutro",
    });
  }
  if (responderOcorrencias && ocorrenciasAbertas > 0) {
    pendencias.push({
      href: "/desempenho/ocorrencias",
      titulo: "Ocorrências",
      texto: `${ocorrenciasAbertas} ocorrência${ocorrenciasAbertas > 1 ? "s" : ""} aguardando resposta`,
      numero: String(ocorrenciasAbertas),
      legenda: "sem resposta",
      nivel: "atencao",
    });
  }

  if (apreciarFaltas && faltasPendentes > 0) {
    pendencias.push({
      href: "/desempenho/faltas-atrasos/apreciacao",
      titulo: "Faltas e atrasos",
      texto: `${faltasPendentes} registro${faltasPendentes > 1 ? "s" : ""} de preceptores aguardando apreciação`,
      numero: String(faltasPendentes),
      legenda: "aguardando",
      nivel: "atencao",
    });
  }

  const atalhos = [
    { href: "/escalas/mes", rotulo: "Escala do mês" },
    ehResidente ? { href: "/escalas/minha", rotulo: "Minha escala" } : { href: "/escalas/rodizio", rotulo: "Quadro de rodízio" },
    { href: "/escalas/folgas", rotulo: ehResidente ? "Pedir folga" : "Folgas" },
    { href: "/cientifico/trabalhos", rotulo: "Trabalhos" },
  ];

  return (
    <>
      <AvisoInstalar />
      <CabecalhoPagina titulo="Início" descricao={`Olá, ${primeiroNome}. ${dataHoje}.`} />

      {acesso === "negado" && (
        <p role="alert" className="mb-6 rounded-xl border border-warning/30 bg-warning/5 px-4 py-3 text-sm text-warning">
          Seu perfil não tem acesso à página solicitada.
        </p>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_25rem]">
        {/* No celular os avisos vêm primeiro; no computador ficam num painel à direita. */}
        <div className="order-2 flex min-w-0 flex-col gap-6 lg:order-1">
          {/* Mesma ordem para todos: Hoje no serviço, Estágios do mês e pendências. O residente vê antes a própria escala. */}
          {ehResidente && <SuaEscala residenteId={usuario.id} hoje={hoje} />}
          <HojeNoServicoCartao dia={diaNoServico} hoje={hoje} publicados={!coordenacao} />
          <EstagiosDoMes hoje={hoje} />

          <BlocoInicio titulo="Precisa da sua atenção">
            {pendencias.length === 0 ? (
              <p className="border-t border-line px-5 py-4 text-sm text-ink-secondary">Nada pendente por aqui.</p>
            ) : (
              <ul>
                {pendencias.map((p) => (
                  <li key={p.href + p.titulo} className="border-t border-line">
                    <Link href={p.href} className="grid grid-cols-[4px_minmax(0,1fr)_auto] items-center gap-4 px-5 py-3 hover:bg-bg/70">
                      <span className={`h-full min-h-9 rounded ${COR_NIVEL[p.nivel]}`} aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-navy">{p.titulo}</span>
                        <span className="block text-[13px] text-ink-secondary">{p.texto}.</span>
                      </span>
                      <span className="text-right">
                        <span className={`block text-xl font-semibold leading-none tabular-nums tracking-tight ${TEXTO_NIVEL[p.nivel]}`}>
                          {p.numero}
                        </span>
                        <span className="mt-1 block text-[11px] text-ink-muted">{p.legenda}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </BlocoInicio>

          {ehResidente && <SuaSemana residenteId={usuario.id} hoje={hoje} />}
        </div>

        <div className="order-1 flex flex-col gap-6 lg:order-2">
          <PainelAvisos itens={avisos} prazos={prazos} proximos={proximos} coordenacao={podeFazer(usuario.perfil, "aviso.publicar")} />
          <section className="hidden rounded-2xl border border-line bg-surface p-5 shadow-card lg:block">
            <h2 className="text-sm font-semibold text-navy">Acesso rápido</h2>
            <ul className="mt-3 grid grid-cols-2 gap-2">
              {atalhos.map((a) => (
                <li key={a.href}>
                  <Link
                    href={a.href}
                    className="block rounded-xl border border-line px-3 py-2.5 text-[13px] font-medium text-navy hover:border-petrol hover:bg-bg/60"
                  >
                    {a.rotulo}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}

function BlocoInicio({
  titulo,
  link,
  extra,
  id,
  children,
}: {
  titulo: React.ReactNode;
  link?: { href: string; rotulo: string };
  /** Controles no canto do cabeçalho, antes do link (ex.: seletor de dia). */
  extra?: React.ReactNode;
  id?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20 overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-4">
        <h2 className="text-sm font-semibold text-navy">{titulo}</h2>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {extra}
        {link && (
          <Link href={link.href} className="inline-flex items-center gap-1 text-[13px] font-medium text-petrol-text hover:underline">
            {link.rotulo}
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        )}
        </div>
      </div>
      {children}
    </section>
  );
}

function Pessoa({ p, compacta = false }: { p: PessoaEscala; compacta?: boolean }) {
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 text-xs font-medium ${
        compacta
          ? `${p.rascunho ? "text-ink-secondary underline decoration-dashed underline-offset-2" : "text-ink"}`
          : `rounded-md border py-0.5 pl-1 pr-2 ${p.rascunho ? "border-dashed border-ink-muted/50 bg-bg text-ink-secondary" : "border-line bg-surface text-ink"}`
      }`}
      title={p.rascunho ? `${p.nome} (rascunho)` : p.nome}
    >
      {p.ano && <EtiquetaAno ano={p.ano} />}
      <span className="truncate">{nomeCurto(p.nome)}</span>
      {p.horario && <span className="shrink-0 text-[11px] font-normal tabular-nums text-ink-secondary">{p.horario}</span>}
    </span>
  );
}

function Selo({ texto, tom }: { texto: string; tom: "ok" | "falta" | "neutro" }) {
  const cor = { ok: "bg-success/10 text-success", falta: "bg-warning/10 text-warning", neutro: "bg-bg text-ink-secondary" }[tom];
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${cor}`}>{texto}</span>;
}

/** Setas para ver outro dia no cartão "Hoje no serviço", com o número do dia do mês no meio. */
function SeletorDia({ dia, hoje }: { dia: string; hoje: string }) {
  const href = (d: string) => (d === hoje ? "/#no-servico" : `/?dia=${d}#no-servico`);
  const seta = (direcao: -1 | 1) => {
    const alvo = somarDias(dia, direcao);
    const rotulo = `${direcao < 0 ? "Dia anterior" : "Próximo dia"}, ${ddmm(alvo)}`;
    const Icone = direcao < 0 ? ChevronLeft : ChevronRight;
    const classe = "grid h-11 w-11 place-items-center text-ink-secondary sm:h-9 sm:w-9";
    return podeIrPara(dia, hoje, direcao) ? (
      <Link href={href(alvo)} scroll={false} aria-label={rotulo} className={`${classe} hover:bg-bg hover:text-navy`}>
        <Icone size={18} aria-hidden="true" />
      </Link>
    ) : (
      <span aria-hidden="true" className={`${classe} opacity-30`}>
        <Icone size={18} />
      </span>
    );
  };
  const ehHoje = dia === hoje;
  return (
    <>
      <nav aria-label="Escolher o dia" className="inline-flex items-center overflow-hidden rounded-xl border border-line bg-surface">
        {seta(-1)}
        <span
          aria-current={ehHoje ? "date" : undefined}
          className={`flex h-11 min-w-20 items-center justify-center gap-1.5 border-x border-line px-2.5 sm:h-9 ${ehHoje ? "bg-active" : ""}`}
        >
          <span className="sr-only">{ehHoje ? "Hoje, " : ""}{isoParaBr(dia)}</span>
          <span aria-hidden="true" className="text-base font-bold tabular-nums text-navy">{dia.slice(8)}</span>
          <span aria-hidden="true" className={`text-[11px] font-semibold uppercase tracking-wide ${ehHoje ? "text-petrol-text" : "text-ink-muted"}`}>
            {SEMANA_CURTA[diaDaSemanaNumero(dia)]}
          </span>
        </span>
        {seta(1)}
      </nav>
      {/* Sempre ocupa o mesmo espaço (invisível em hoje), para o seletor não mudar de lugar ao trocar de dia. */}
      <Link
        href="/#no-servico"
        scroll={false}
        aria-hidden={ehHoje || undefined}
        tabIndex={ehHoje ? -1 : undefined}
        className={`rounded-full border border-petrol/30 bg-active px-3 py-1 text-[12.5px] font-semibold text-petrol-text hover:bg-petrol/15 ${ehHoje ? "invisible" : ""}`}
      >
        Voltar para hoje
      </Link>
    </>
  );
}

async function HojeNoServicoCartao({ dia, hoje, publicados }: { dia: string; hoje: string; publicados: boolean }) {
  const h = await hojeNoServico(dia, publicados);
  const ehHoje = dia === hoje;
  const blocos: { nome: string; selo?: { texto: string; tom: "ok" | "falta" | "neutro" }; pessoas: PessoaEscala[]; faltam?: number }[] = [
    ...(h.diaUtil
      ? h.locais.map((l) => ({
          nome: l.nome,
          selo: l.cobertura > 0 ? { texto: `${l.pessoas.length}/${l.cobertura}`, tom: l.pessoas.length < l.cobertura ? ("falta" as const) : ("ok" as const) } : undefined,
          pessoas: l.pessoas,
          faltam: Math.max(0, l.cobertura - l.pessoas.length),
        }))
      : // Sábado e feriado: a rotina é escalada e vem primeiro. Domingo não tem escala.
        h.domingo
        ? []
        : [{ nome: "Rotina", selo: { texto: String(h.rotina.length), tom: "neutro" as const }, pessoas: h.rotina }]),
    { nome: "Noturno", selo: { texto: "19h–22h", tom: "neutro" }, pessoas: h.noturno },
    { nome: "Folga", selo: { texto: String(h.folga.length), tom: "neutro" }, pessoas: h.folga },
    ...(h.diaUtil ? [{ nome: "Rotina (7h–19h)", selo: { texto: String(h.rotina.length), tom: "neutro" as const }, pessoas: h.rotina }] : []),
  ];
  return (
    <BlocoInicio
      id="no-servico"
      titulo={
        <>
          {ehHoje ? "Hoje no serviço" : "No serviço"}
          {!ehHoje && (
            <span className="font-medium text-ink-secondary">
              {" "}· {nomeDoDiaCompleto(diaDaSemanaNumero(dia)).toLocaleLowerCase("pt-BR")}, {ddmm(dia)}
            </span>
          )}
          {h.feriado && <span className="font-medium text-ink-secondary"> · {h.feriado}</span>}
        </>
      }
      extra={<SeletorDia dia={dia} hoje={hoje} />}
      link={{ href: `/escalas/mes?mes=${dia.slice(0, 7)}`, rotulo: "Escala do mês" }}
    >
      {/* Colunas pela largura do próprio cartão (não da tela), para os nomes não ficarem cortados. */}
      <div className="@container">
      <div className="-mb-px grid border-t border-line @lg:grid-cols-2 @4xl:grid-cols-4">
        {blocos.map((b) => (
          <div key={b.nome} className="min-w-0 border-b border-line px-5 py-4 @lg:[&:nth-child(odd)]:border-r @4xl:border-r @4xl:[&:nth-child(4n)]:border-r-0">
            <div className="mb-2.5 flex items-baseline justify-between gap-2">
              <span className="truncate text-[13px] font-semibold text-navy">{b.nome}</span>
              {b.selo && <Selo {...b.selo} />}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {b.pessoas.map((p) => <Pessoa key={p.id} p={p} />)}
              {!!b.faltam && (
                <span className="rounded-md border border-dashed border-warning/50 bg-warning/5 px-2 py-0.5 text-xs font-medium text-warning">
                  Falta{b.faltam > 1 ? "m" : ""} {b.faltam}
                </span>
              )}
              {b.pessoas.length === 0 && !b.faltam && <span className="text-xs text-ink-muted">Ninguém</span>}
            </div>
          </div>
        ))}
      </div>
      </div>
    </BlocoInicio>
  );
}

async function EstagiosDoMes({ hoje }: { hoje: string }) {
  const { grupos, trocas } = await estagiosAgora(hoje);
  return (
    <BlocoInicio titulo="Estágios do mês" link={{ href: "/escalas/rodizio", rotulo: "Quadro de rodízio" }}>
      <div className="grid border-t border-line md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 border-b border-line px-5 py-4 md:border-b-0 md:border-r">
          <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Agora</p>
          {grupos.length === 0 ? (
            <p className="text-sm text-ink-secondary">Ninguém em estágio ou de férias hoje.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {grupos.map((g) => (
                <li key={g.chave} className="grid grid-cols-[8.5rem_minmax(0,1fr)] items-start gap-3">
                  <span
                    className={`truncate rounded-md px-2 py-1 text-xs font-semibold ${
                      g.cor === "ferias" ? "bg-gold/20 text-navy shadow-[inset_3px_0_0_var(--atlas-gold)]" : CORES_SERVICO[g.cor].classe
                    }`}
                    title={g.externo ? `${g.rotulo} (externo)` : g.rotulo}
                  >
                    {g.rotulo}
                  </span>
                  <span className="flex flex-wrap gap-x-3 gap-y-1.5">
                    {g.pessoas.map((p) => (
                      <span key={p.id} className="inline-flex items-center gap-1.5">
                        <Pessoa p={p} />
                        <span className="text-[11px] text-ink-muted">até {diaMes(p.ate)}</span>
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="min-w-0 px-5 py-4">
          <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Trocas nos próximos 15 dias</p>
          {trocas.length === 0 ? (
            <p className="text-sm text-ink-secondary">Nenhuma troca prevista.</p>
          ) : (
            <ol className="flex flex-col gap-2.5">
              {trocas.map((t) => (
                <li key={t.id} className="text-[13px]">
                  <span className="flex items-center justify-between gap-2">
                    <Pessoa p={{ id: t.id, nome: t.nome, ano: t.ano, rascunho: false }} />
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-petrol-text">
                      {SEMANA[diaDaSemanaNumero(t.inicio)]} {diaMes(t.inicio)}
                    </span>
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-ink-secondary">
                    {t.de} <ArrowRight size={11} className="inline align-[-1px]" aria-hidden="true" />
                    <span className="sr-only"> para </span> {t.para}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </BlocoInicio>
  );
}

async function SuaEscala({ residenteId, hoje }: { residenteId: string; hoje: string }) {
  const ano = Number(hoje.slice(0, 4));
  const [semana, estagios, proximoPlantao, proximaFolga] = await Promise.all([
    semanaDoResidente(residenteId, hoje),
    estagiosDoAno(residenteId, ano),
    db.shiftAssignment.findFirst({
      where: { residentId: residenteId, status: "PUBLISHED", shift: { date: { gt: paraDate(hoje) } } },
      orderBy: { shift: { date: "asc" } },
      select: { shift: { select: { date: true, kind: true } } },
    }),
    db.leaveRequest.findFirst({
      where: {
        residentId: residenteId,
        status: "APPROVED",
        endDate: { gt: paraDate(hoje) },
        OR: [{ shiftAssignmentId: null }, { shiftAssignment: { status: "PUBLISHED" } }],
      },
      orderBy: { startDate: "asc" },
      select: { startDate: true, origin: true },
    }),
  ]);
  const hojeItens = semana[0]?.itens ?? [];
  const estagioAtual = estagios.find((e) => e.inicio <= hoje && e.fim >= hoje);
  const proximoEstagio = estagios.find((e) => e.inicio > hoje);

  const destaques = [
    {
      rotulo: "Hoje",
      valor: hojeItens.length > 0 ? hojeItens.map((i) => i.rotulo).join(" + ") : semana[0]?.fimDeSemanaOuFeriado ? "Sem escala" : "Rotina",
      detalhe: hojeItens.map((i) => i.detalhe).filter(Boolean).join(" · ") || (semana[0]?.fimDeSemanaOuFeriado ? "Fim de semana ou feriado" : "7h às 19h"),
    },
    proximoPlantao
      ? {
          rotulo: "Próxima escala",
          valor: `${TURNO_ESCALADO[proximoPlantao.shift.kind].rotulo} · ${SEMANA[diaDaSemanaNumero(diaIso(proximoPlantao.shift.date))]} ${diaMes(diaIso(proximoPlantao.shift.date))}`,
          detalhe: TURNO_ESCALADO[proximoPlantao.shift.kind].horario,
        }
      : { rotulo: "Próxima escala", valor: "Nenhuma publicada", detalhe: "Rotina de sábado e feriado ou noturno" },
    proximaFolga
      ? {
          rotulo: "Próxima folga",
          valor: `${SEMANA[diaDaSemanaNumero(diaIso(proximaFolga.startDate))]} ${diaMes(diaIso(proximaFolga.startDate))}`,
          detalhe: proximaFolga.origin === "PLANNED" ? "Folga planejada" : "Folga aprovada",
        }
      : { rotulo: "Próxima folga", valor: "Nenhuma marcada", detalhe: "Peça em Folgas" },
  ];

  return (
    <BlocoInicio titulo="Sua escala" link={{ href: "/escalas/minha", rotulo: "Minha escala" }}>
      <div className="grid border-t border-line sm:grid-cols-3">
        {destaques.map((d) => (
          <div key={d.rotulo} className="min-w-0 border-b border-line px-5 py-4 sm:border-b-0 sm:border-r sm:last:border-r-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{d.rotulo}</p>
            <p className="mt-1.5 truncate text-lg font-semibold tracking-tight text-navy">{d.valor}</p>
            <p className="text-[13px] text-ink-secondary">{d.detalhe}</p>
          </div>
        ))}
      </div>
      {estagios.length > 0 && (
        <div className="border-t border-line px-5 pb-5 pt-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Seus estágios em {ano}</p>
          <LinhaEstagios estagios={estagios} hoje={hoje} ano={ano} />
          <p className="mt-2 text-xs text-ink-secondary">
            {estagioAtual
              ? `${estagioAtual.rotulo} até ${dataBr(estagioAtual.fim)}${proximoEstagio ? `; depois, ${proximoEstagio.rotulo}` : ""}.`
              : proximoEstagio
                ? `Próximo: ${proximoEstagio.rotulo}, a partir de ${dataBr(proximoEstagio.inicio)}.`
                : "Nenhum estágio a partir de hoje neste ano."}
          </p>
        </div>
      )}
    </BlocoInicio>
  );
}

function LinhaEstagios({ estagios, hoje, ano }: { estagios: PeriodoLinha[]; hoje: string; ano: number }) {
  const inicioAno = Date.UTC(ano, 0, 1);
  const total = (Date.UTC(ano + 1, 0, 1) - inicioAno) / 86_400_000;
  const pos = (iso: string) => Math.min(Math.max((Date.parse(`${iso}T00:00:00Z`) - inicioAno) / 86_400_000, 0), total);
  const pct = (n: number) => `${(n / total) * 100}%`;
  return (
    <div className="relative mt-2.5 h-8 overflow-hidden rounded-lg bg-bg" role="img" aria-label="Linha do tempo dos estágios do ano">
      {estagios.map((e) => {
        const passado = e.fim < hoje;
        const atual = e.inicio <= hoje && e.fim >= hoje;
        const cor = atual
          ? "bg-petrol text-white"
          : passado
            ? "bg-line/80 text-ink-muted"
            : e.tipo === "FERIAS"
              ? "bg-gold/25 text-navy"
              : e.tipo === "EXTERNAL"
                ? "bg-navy text-white"
                : "bg-active text-petrol-text";
        const ini = pos(e.inicio);
        return (
          <span
            key={e.id}
            title={`${e.rotulo}: ${diaMes(e.inicio)} a ${diaMes(e.fim)}`}
            className={`absolute inset-y-0 flex items-center overflow-hidden whitespace-nowrap rounded-md px-2 text-[11px] font-medium ${cor}`}
            style={{ left: `calc(${pct(ini)} + 1px)`, width: `calc(${pct(pos(e.fim) + 1 - ini)} - 2px)` }}
          >
            <span className="truncate">{e.rotulo}</span>
          </span>
        );
      })}
    </div>
  );
}

async function SuaSemana({ residenteId, hoje }: { residenteId: string; hoje: string }) {
  const semana = await semanaDoResidente(residenteId, hoje);
  const cor = { diaria: "bg-active text-petrol-text", plantao: "bg-navy text-white", folga: "bg-success/10 text-success" } as const;
  return (
    <BlocoInicio titulo="Sua semana" link={{ href: "/escalas/minha", rotulo: "Minha escala" }}>
      <div className="overflow-x-auto border-t border-line">
        <ol className="grid min-w-[38rem] grid-cols-7">
          {semana.map((d, i) => (
            <li
              key={d.dia}
              className={`min-w-0 border-r border-line px-2.5 pb-4 pt-3 last:border-r-0 ${d.fimDeSemanaOuFeriado ? "bg-bg/70" : ""} ${
                i === 0 ? "shadow-[inset_0_3px_0_var(--atlas-petrol)]" : ""
              }`}
            >
              <p className="mb-2.5 flex items-baseline gap-1.5">
                <span className={`text-lg font-semibold tabular-nums tracking-tight ${i === 0 ? "text-petrol-text" : "text-navy"}`}>{d.dia.slice(8)}</span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{i === 0 ? "hoje" : SEMANA[diaDaSemanaNumero(d.dia)]}</span>
              </p>
              <div className="flex flex-col items-start gap-1">
                {d.itens.length === 0 ? (
                  <span className="text-xs text-ink-muted">{d.fimDeSemanaOuFeriado ? "—" : "Rotina"}</span>
                ) : (
                  d.itens.map((it, k) => (
                    <span key={k} className={`max-w-full truncate rounded-md px-2 py-0.5 text-xs font-medium ${cor[it.tipo]}`}>
                      {it.rotulo}
                      {it.detalhe && <span className="sr-only"> {it.detalhe}</span>}
                    </span>
                  ))
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </BlocoInicio>
  );
}

/** Início do egresso (concluiu a residência): só os atalhos de consulta do próprio histórico. */
function InicioEgresso({ nome }: { nome: string }) {
  const atalhos = [
    {
      href: "/desempenho/historico",
      titulo: "Histórico de desempenho",
      texto: "Suas notas de cada quadrimestre, do R1 ao R3.",
    },
    {
      href: "/cientifico/trabalhos",
      titulo: "Trabalhos científicos",
      texto: "Os trabalhos de que você participou e os arquivos deles.",
    },
  ];
  return (
    <>
      <CabecalhoPagina
        titulo="Início"
        descricao={`Olá, ${nome.split(" ")[0]}. Você concluiu a residência: o Atlas fica disponível para consultar o seu histórico.`}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {atalhos.map((a) => (
          <Link
            key={a.href}
            href={a.href}
            className="group rounded-2xl border border-line bg-surface p-5 shadow-card hover:border-petrol"
          >
            <span className="flex items-center justify-between gap-3">
              <span className="text-base font-semibold text-navy">{a.titulo}</span>
              <ArrowRight size={18} className="text-petrol-text transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </span>
            <span className="mt-1.5 block text-sm text-ink-secondary">{a.texto}</span>
          </Link>
        ))}
      </div>
    </>
  );
}
