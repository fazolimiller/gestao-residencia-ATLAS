import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck, Paperclip } from "lucide-react";
import { exigirUsuario } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";
import { db } from "@/lib/db";
import { CabecalhoPagina, Cartao } from "@/components/ui/cabecalho-pagina";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { EtiquetaAno } from "@/components/escala/etiqueta-ano";
import { Segmentado } from "@/components/ui/segmentado";
import { ROTULO_SITUACAO_TROCA, type SituacaoTroca } from "@/lib/trocas/regras";
import { cancelarTroca, excluirTroca } from "@/server/trocas-acoes";
import { FormularioTroca } from "./formulario";
import { FormularioResposta } from "./resposta";

export const metadata: Metadata = { title: "Trocas" };

const POR_PAGINA = 20;

const fmtDataHora = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const quando = (d: Date) => fmtDataHora.format(d).replace(",", " às");

const COR_SITUACAO: Record<SituacaoTroca, string> = {
  PENDING: "bg-warning/10 text-warning",
  GRANTED: "bg-success/10 text-success",
  DENIED: "bg-danger/10 text-danger",
  CANCELLED: "bg-bg text-ink-muted ring-1 ring-inset ring-line",
};

function Selo({ situacao }: { situacao: SituacaoTroca }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${COR_SITUACAO[situacao]}`}>
      {ROTULO_SITUACAO_TROCA[situacao]}
    </span>
  );
}

type Anexo = { id: string; fileName: string; sizeBytes: number };

function tamanho(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function Anexos({ anexos }: { anexos: Anexo[] }) {
  if (anexos.length === 0) return null;
  return (
    <ul className="mt-2.5 flex flex-wrap gap-2" aria-label="Anexos">
      {anexos.map((a) => (
        <li key={a.id}>
          <a
            href={`/escalas/trocas/anexo/${a.id}`}
            className="inline-flex max-w-72 items-center gap-1.5 rounded-lg border border-line bg-bg px-2.5 py-1 text-xs font-medium text-petrol-text hover:border-ink-muted/40"
          >
            <Paperclip size={13} className="shrink-0" aria-hidden="true" />
            <span className="truncate">{a.fileName}</span>
            <span className="shrink-0 text-ink-muted">({tamanho(a.sizeBytes)})</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Texto do pedido ou da resposta, com as quebras de linha que a pessoa digitou. */
function TextoLivre({ children }: { children: string }) {
  return <p className="whitespace-pre-wrap break-words text-sm text-ink">{children}</p>;
}

/** Resposta da coordenação (ou o cancelamento), mostrada no histórico. */
function Desfecho({
  x,
}: {
  x: { status: SituacaoTroca; response: string | null; respondedAt: Date | null; cancelledAt: Date | null; respondedBy: { name: string } | null };
}) {
  if (x.status === "CANCELLED") {
    return <p className="mt-3 text-xs text-ink-muted">Cancelado por quem pediu{x.cancelledAt ? ` em ${quando(x.cancelledAt)}` : ""}.</p>;
  }
  if (!x.response) return null;
  return (
    <div className="mt-3 rounded-xl border border-line bg-bg/60 px-3.5 py-2.5">
      <p className="mb-1 text-xs font-semibold text-ink-secondary">
        Resposta da coordenação{x.respondedBy ? ` (${x.respondedBy.name})` : ""}
        {x.respondedAt ? `, ${quando(x.respondedAt)}` : ""}
      </p>
      <TextoLivre>{x.response}</TextoLivre>
    </div>
  );
}

const SELECAO = {
  id: true,
  text: true,
  status: true,
  response: true,
  respondedAt: true,
  cancelledAt: true,
  createdAt: true,
  respondedBy: { select: { name: true } },
  attachments: { select: { id: true, fileName: true, sizeBytes: true }, orderBy: { createdAt: "asc" } },
} as const;

export default async function Trocas({ searchParams }: PageProps<"/escalas/trocas">) {
  const usuario = await exigirUsuario();
  const p = await searchParams;
  const texto = (v: unknown) => (typeof v === "string" ? v : undefined);

  if (podeFazer(usuario.perfil, "troca.ver")) {
    return (
      <VisaoGeral
        responde={podeFazer(usuario.perfil, "troca.responder")}
        residente={texto(p.residente)}
        situacao={texto(p.situacao)}
        quantos={Number(texto(p.quantos)) || POR_PAGINA}
      />
    );
  }
  if (podeFazer(usuario.perfil, "troca.pedir")) return <VisaoResidente usuarioId={usuario.id} />;

  return (
    <>
      <CabecalhoPagina titulo="Trocas" descricao="Pedidos de troca dos residentes." />
      <Cartao titulo="Sem ações para o seu perfil">Residentes pedem trocas e a coordenação responde.</Cartao>
    </>
  );
}

/* -------------------------------- Residente -------------------------------- */

async function VisaoResidente({ usuarioId }: { usuarioId: string }) {
  const pedidos = await db.swapRequest.findMany({
    where: { residentId: usuarioId },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: SELECAO,
  });
  const abertos = pedidos.filter((x) => x.status === "PENDING");
  const historico = pedidos.filter((x) => x.status !== "PENDING");

  return (
    <>
      <CabecalhoPagina
        titulo="Trocas"
        descricao="Peça a troca de um plantão, de uma folga ou de qualquer outra coisa da escala. A coordenação responde e faz os ajustes na Escala do mês; você é avisado no sino."
      />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Cartao titulo="Novo pedido">
          <FormularioTroca />
        </Cartao>

        <div className="flex flex-col gap-6">
          <section aria-labelledby="t-meus-abertos" className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
            <h2 id="t-meus-abertos" className="px-6 pb-3 pt-5 text-base font-semibold tracking-tight text-navy">
              Aguardando resposta
            </h2>
            {abertos.length === 0 ? (
              <p className="border-t border-line px-6 py-4 text-sm text-ink-secondary">Nenhum pedido aguardando resposta.</p>
            ) : (
              <ul className="border-t border-line">
                {abertos.map((x) => (
                  <li key={x.id} className="border-b border-line px-6 py-4 last:border-0">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-ink-muted">Pedido em {quando(x.createdAt)}</p>
                      <Selo situacao={x.status} />
                    </div>
                    <TextoLivre>{x.text}</TextoLivre>
                    <Anexos anexos={x.attachments} />
                    <div className="mt-3">
                      <BotaoAcao
                        acao={cancelarTroca.bind(null, x.id)}
                        rotulo="Cancelar pedido"
                        variante="discreto"
                        perigo
                        tituloConfirmacao="Cancelar o pedido?"
                        confirmacao="O pedido deixa de aguardar resposta e fica no histórico como cancelado."
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="t-meu-historico" className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
            <h2 id="t-meu-historico" className="px-6 pb-3 pt-5 text-base font-semibold tracking-tight text-navy">
              Histórico
            </h2>
            {historico.length === 0 ? (
              <p className="border-t border-line px-6 py-4 text-sm text-ink-secondary">Nenhum pedido finalizado ainda.</p>
            ) : (
              <ul className="border-t border-line">
                {historico.map((x) => (
                  <li key={x.id} className="border-b border-line px-6 py-4 last:border-0">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-ink-muted">Pedido em {quando(x.createdAt)}</p>
                      <Selo situacao={x.status} />
                    </div>
                    <TextoLivre>{x.text}</TextoLivre>
                    <Anexos anexos={x.attachments} />
                    <Desfecho x={x} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

/* ----------------------- Coordenação e preceptores ----------------------- */

const SITUACOES_HISTORICO = ["GRANTED", "DENIED", "CANCELLED"] as const;

async function VisaoGeral({
  responde,
  residente,
  situacao,
  quantos,
}: {
  /** Coordenação: responde e exclui. Preceptores só leem. */
  responde: boolean;
  residente?: string;
  situacao?: string;
  quantos: number;
}) {
  const filtroSituacao = SITUACOES_HISTORICO.find((s) => s === situacao);
  const limite = Math.min(Math.max(quantos, POR_PAGINA), 500);
  const ondeHistorico = {
    status: filtroSituacao ?? { in: [...SITUACOES_HISTORICO] },
    ...(residente ? { residentId: residente } : {}),
  };
  const comResidente = { ...SELECAO, resident: { select: { name: true, residentProfile: { select: { year: true } } } } } as const;

  const [abertos, historico, totalHistorico, residentes] = await Promise.all([
    db.swapRequest.findMany({ where: { status: "PENDING" }, orderBy: { createdAt: "asc" }, select: comResidente }),
    db.swapRequest.findMany({
      where: ondeHistorico,
      orderBy: [{ respondedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      take: limite,
      select: comResidente,
    }),
    db.swapRequest.count({ where: ondeHistorico }),
    db.user.findMany({
      where: { swapRequests: { some: {} } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const params = (mudar: Record<string, string | undefined>) => {
    const atual: Record<string, string | undefined> = { residente, situacao: filtroSituacao, ...mudar };
    const q = new URLSearchParams(Object.entries(atual).filter((e): e is [string, string] => !!e[1]));
    return `/escalas/trocas${q.size ? `?${q}` : ""}`;
  };

  const Quem = ({ x }: { x: (typeof abertos)[number] }) => (
    <p className="flex items-center gap-2 text-sm font-semibold text-navy">
      {x.resident.residentProfile && <EtiquetaAno ano={x.resident.residentProfile.year} />}
      {x.resident.name}
    </p>
  );

  return (
    <>
      <CabecalhoPagina
        titulo="Trocas"
        descricao={
          responde
            ? "Pedidos de troca dos residentes. Responda cada um e faça os ajustes à mão na Escala do mês: a resposta não altera a escala."
            : "Pedidos de troca dos residentes e as respostas da coordenação."
        }
        acoes={
          <div className="flex flex-col-reverse rounded-xl border border-line bg-surface px-3.5 py-2">
            <span className="text-xs text-ink-muted">aguardando</span>
            <span className={`text-lg font-semibold tabular-nums leading-tight tracking-tight ${abertos.length ? "text-warning" : "text-navy"}`}>
              {abertos.length}
            </span>
          </div>
        }
      />

      <section aria-labelledby="t-aguardando">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 id="t-aguardando" className="text-base font-semibold tracking-tight text-navy">
            Aguardando resposta
          </h2>
          {abertos.length > 1 && <span className="text-xs text-ink-muted">mais antigos primeiro</span>}
        </div>
        {abertos.length === 0 ? (
          <p className="flex items-center gap-2 rounded-2xl border border-line bg-surface px-5 py-4 text-sm text-ink-secondary shadow-card">
            <CircleCheck size={16} className="text-success" aria-hidden="true" />
            Nenhum pedido aguardando resposta.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {abertos.map((x) => (
              <li
                key={x.id}
                className={`grid overflow-hidden rounded-2xl border border-line bg-surface shadow-card ${responde ? "lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]" : ""}`}
              >
                <div className="min-w-0 px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Quem x={x} />
                    <span className="text-xs text-ink-muted">Pedido em {quando(x.createdAt)}</span>
                  </div>
                  <div className="mt-2.5 border-l-2 border-line pl-3">
                    <TextoLivre>{x.text}</TextoLivre>
                  </div>
                  <Anexos anexos={x.attachments} />
                  {responde && (
                    <div className="mt-4">
                      <BotaoAcao
                        acao={excluirTroca.bind(null, x.id)}
                        rotulo="Excluir pedido"
                        variante="discreto"
                        perigo
                        tituloConfirmacao="Excluir o pedido?"
                        confirmacao={`O pedido de ${x.resident.name} e os anexos serão apagados de vez e não vão para o histórico. ${x.resident.name.split(" ")[0]} recebe um aviso.`}
                      />
                    </div>
                  )}
                </div>
                {responde && (
                  <div className="min-w-0 border-t border-line px-5 py-4 lg:border-l lg:border-t-0">
                    <FormularioResposta id={x.id} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="t-historico" className="mt-8 overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 id="t-historico" className="text-base font-semibold tracking-tight text-navy">
            Histórico
          </h2>
          <form method="get" className="flex flex-wrap items-center gap-2">
            {filtroSituacao && <input type="hidden" name="situacao" value={filtroSituacao} />}
            <label htmlFor="f-residente" className="sr-only">
              Residente
            </label>
            <select
              id="f-residente"
              name="residente"
              defaultValue={residente ?? ""}
              className="rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value="">Todos os residentes</option>
              {residentes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <button type="submit" className="rounded-xl border border-line bg-surface px-3 py-2 text-sm font-medium text-navy hover:border-ink-muted/40">
              Filtrar
            </button>
            <Segmentado
              rotulo="Situação"
              opcoes={[
                { v: undefined, r: "Todos" },
                { v: "GRANTED", r: "Atendidos" },
                { v: "DENIED", r: "Negados" },
                { v: "CANCELLED", r: "Cancelados" },
              ].map((o) => ({ chave: o.r, href: params({ situacao: o.v }), rotulo: o.r, ativo: filtroSituacao === o.v }))}
            />
          </form>
        </div>

        {historico.length === 0 ? (
          <p className="px-5 py-6 text-sm text-ink-secondary">Nenhum pedido finalizado com esses filtros.</p>
        ) : (
          <ul>
            {historico.map((x) => (
              <li key={x.id} className="border-b border-line px-5 py-4 last:border-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Quem x={x} />
                  <span className="flex items-center gap-2 text-xs text-ink-muted">
                    Pedido em {quando(x.createdAt)}
                    <Selo situacao={x.status} />
                  </span>
                </div>
                <div className="mt-2.5 border-l-2 border-line pl-3">
                  <TextoLivre>{x.text}</TextoLivre>
                </div>
                <Anexos anexos={x.attachments} />
                <Desfecho x={x} />
              </li>
            ))}
          </ul>
        )}
        {totalHistorico > historico.length && (
          <Link
            href={`${params({})}${params({}).includes("?") ? "&" : "?"}quantos=${limite + POR_PAGINA}`}
            scroll={false}
            className="block border-t border-line py-3 text-center text-[13px] font-medium text-petrol-text hover:bg-bg/60"
          >
            Carregar mais {Math.min(POR_PAGINA, totalHistorico - historico.length)}
          </Link>
        )}
      </section>
    </>
  );
}
