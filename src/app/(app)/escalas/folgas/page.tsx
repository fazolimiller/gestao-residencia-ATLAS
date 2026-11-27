import type { Metadata } from "next";
import { exigirUsuario } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";
import { db } from "@/lib/db";
import { formatarDiaCalendario, hojeDia } from "@/lib/datas";
import { CabecalhoPagina, Cartao } from "@/components/ui/cabecalho-pagina";
import { BotaoAcao } from "@/components/ui/botao-acao";
import { ROTULO_TIPO_PLANTAO, dataCurta } from "@/lib/escala/descricao";
import { diaIso } from "@/lib/escala/servico";
import { ROTULO_STATUS } from "@/lib/folgas";
import { cancelarPedido } from "@/server/folgas-acoes";
import { FormularioPedido } from "./formulario-pedido";
import { DecidirPedido } from "./decidir-pedido";

export const metadata: Metadata = { title: "Folgas" };

function periodo(ini: Date, fim: Date) {
  return ini.getTime() === fim.getTime()
    ? formatarDiaCalendario(ini)
    : `${formatarDiaCalendario(ini)} a ${formatarDiaCalendario(fim)}`;
}

const COR_STATUS = {
  PENDING: "bg-warning/10 text-warning",
  APPROVED: "bg-success/10 text-success",
  REJECTED: "bg-danger/10 text-danger",
  CANCELLED: "bg-bg text-ink-muted",
} as const;

function Selo({ status }: { status: keyof typeof ROTULO_STATUS }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${COR_STATUS[status]}`}>
      {ROTULO_STATUS[status]}
    </span>
  );
}

export default async function Folgas({ searchParams }: PageProps<"/escalas/folgas">) {
  const usuario = await exigirUsuario();
  const hoje = hojeDia();
  const { troca } = await searchParams;

  if (podeFazer(usuario.perfil, "folga.decidir")) return <VisaoCoordenacao hoje={hoje} />;
  if (podeFazer(usuario.perfil, "folga.pedir")) return <VisaoResidente usuarioId={usuario.id} hoje={hoje} troca={typeof troca === "string" ? troca : undefined} />;

  return (
    <>
      <CabecalhoPagina titulo="Folgas" descricao="Pedidos, aprovações e folgas planejadas." />
      <Cartao titulo="Sem ações para o seu perfil">
        Residentes pedem folga e a coordenação decide. Para ver quem está de folga em cada dia, abra a Escala do mês.
      </Cartao>
    </>
  );
}

async function VisaoResidente({ usuarioId, hoje, troca }: { usuarioId: string; hoje: Date; troca?: string }) {
  const [pedidos, previstas, planejadas] = await Promise.all([
    db.leaveRequest.findMany({
      where: { residentId: usuarioId, origin: "REQUESTED" },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        startDate: true,
        endDate: true,
        status: true,
        leaveType: true,
        justification: true,
        decisionNote: true,
        replacesId: true,
      },
    }),
    // Folgas planejadas só aparecem depois que o plantão de origem for publicado.
    db.leaveRequest.findMany({
      where: {
        residentId: usuarioId,
        status: "APPROVED",
        endDate: { gte: hoje },
        OR: [{ shiftAssignmentId: null }, { shiftAssignment: { status: "PUBLISHED" } }],
      },
      orderBy: { startDate: "asc" },
      take: 20,
      select: { id: true, startDate: true, endDate: true, origin: true, leaveType: true },
    }),
    db.leaveRequest.findMany({
      where: {
        residentId: usuarioId,
        origin: "PLANNED",
        status: "APPROVED",
        startDate: { gte: hoje },
        shiftAssignment: { status: "PUBLISHED" },
      },
      orderBy: { startDate: "asc" },
      select: { id: true, startDate: true },
    }),
  ]);

  const emTroca = new Set(pedidos.filter((p) => p.status === "PENDING" && p.replacesId).map((p) => p.replacesId!));

  return (
    <>
      <CabecalhoPagina
        titulo="Folgas"
        descricao="Peça folga ou a troca de uma folga planejada. A coordenação decide e você é avisado."
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <Cartao titulo="Novo pedido">
          <FormularioPedido
            trocaInicial={troca}
            planejadas={planejadas
              .filter((p) => !emTroca.has(p.id))
              .map((p) => ({ id: p.id, rotulo: formatarDiaCalendario(p.startDate) }))}
          />
        </Cartao>

        <div className="flex flex-col gap-6">
          <Cartao titulo="Meus pedidos">
            {pedidos.length === 0 ? (
              <p>Você ainda não fez pedidos.</p>
            ) : (
              <ul className="divide-y divide-line">
                {pedidos.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-navy">{periodo(p.startDate, p.endDate)}</span>
                        <Selo status={p.status} />
                      </div>
                      <div className="text-xs text-ink-muted">{p.leaveType}</div>
                      {p.justification && <div className="mt-1 text-xs text-ink-secondary">Motivo: {p.justification}</div>}
                      {p.decisionNote && <div className="mt-1 text-xs text-ink-secondary">Observação da coordenação: {p.decisionNote}</div>}
                    </div>
                    {p.status === "PENDING" && (
                      <BotaoAcao
                        acao={cancelarPedido.bind(null, p.id)}
                        rotulo="Cancelar pedido"
                        variante="discreto"
                        perigo
                        tituloConfirmacao="Cancelar o pedido?"
                        confirmacao="O pedido deixa de aguardar decisão. Você poderá fazer outro depois."
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Cartao>

          <Cartao titulo="Minhas folgas previstas">
            {previstas.length === 0 ? (
              <p>Nenhuma folga prevista.</p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {previstas.map((f) => (
                  <li key={f.id}>
                    {periodo(f.startDate, f.endDate)} · {f.origin === "PLANNED" ? "Folga planejada" : (f.leaveType ?? "Folga aprovada")}
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
        </div>
      </div>
    </>
  );
}

async function VisaoCoordenacao({ hoje }: { hoje: Date }) {
  const [pendentes, decididos] = await Promise.all([
    db.leaveRequest.findMany({
      where: { origin: "REQUESTED", status: "PENDING" },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        residentId: true,
        startDate: true,
        endDate: true,
        leaveType: true,
        justification: true,
        replacesId: true,
        resident: { select: { year: true, user: { select: { name: true } } } },
      },
    }),
    db.leaveRequest.findMany({
      where: { origin: "REQUESTED", status: { in: ["APPROVED", "REJECTED"] } },
      orderBy: { decidedAt: "desc" },
      take: 15,
      select: {
        id: true,
        startDate: true,
        endDate: true,
        status: true,
        leaveType: true,
        decisionNote: true,
        resident: { select: { user: { select: { name: true } } } },
      },
    }),
  ]);

  // O que o residente já tem escalado no período pedido, para a coordenação decidir com contexto.
  const conflitos = new Map<string, string[]>();
  for (const p of pendentes) {
    const linhas: string[] = [];
    const [plantoes, diarias, periodos] = await Promise.all([
      db.shiftAssignment.findMany({
        where: { residentId: p.residentId, shift: { date: { gte: p.startDate, lte: p.endDate } } },
        select: { shift: { select: { date: true, kind: true } } },
      }),
      db.dailyAssignment.findMany({
        where: { residentId: p.residentId, date: { gte: p.startDate, lte: p.endDate } },
        select: { date: true, site: { select: { name: true } } },
      }),
      db.rotation.findMany({
        where: { residentId: p.residentId, startDate: { lte: p.endDate }, endDate: { gte: p.startDate } },
        select: { type: true, startDate: true, endDate: true, site: { select: { name: true } } },
      }),
    ]);
    for (const x of plantoes) {
      linhas.push(`Plantão ${ROTULO_TIPO_PLANTAO[x.shift.kind].toLowerCase()} em ${dataCurta(diaIso(x.shift.date))}`);
    }
    for (const x of diarias) linhas.push(`Escala diária (${x.site.name}) em ${dataCurta(diaIso(x.date))}`);
    for (const x of periodos) {
      linhas.push(
        `${x.type === "VACATION" ? "Férias" : `Estágio em ${x.site?.name}`} de ${dataCurta(diaIso(x.startDate))} a ${dataCurta(diaIso(x.endDate))}`,
      );
    }
    conflitos.set(p.id, linhas);
  }

  return (
    <>
      <CabecalhoPagina
        titulo="Folgas"
        descricao="Pedidos de folga aguardando decisão. Quem pede é avisado quando você decide."
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <Cartao titulo={`Pedidos pendentes (${pendentes.length})`}>
          {pendentes.length === 0 ? (
            <p>Nenhum pedido aguardando decisão.</p>
          ) : (
            <ul className="divide-y divide-line">
              {pendentes.map((p) => {
                const linhas = conflitos.get(p.id) ?? [];
                const nome = p.resident.user.name;
                return (
                  <li key={p.id} className="py-4">
                    <div className="font-medium text-navy">
                      {nome} <span className="text-xs font-normal text-ink-muted">{p.resident.year}</span>
                    </div>
                    <div className="text-sm text-ink">
                      {periodo(p.startDate, p.endDate)} · {p.leaveType}
                      {p.replacesId && <span className="text-xs text-ink-muted"> (troca de uma folga planejada)</span>}
                    </div>
                    {p.justification && <div className="mt-1 text-xs text-ink-secondary">Motivo: {p.justification}</div>}
                    {linhas.length > 0 ? (
                      <div className="mt-2 rounded-lg border border-warning/40 bg-warning/5 px-3 py-2 text-xs text-ink">
                        <strong className="text-warning">No período, {nome} tem:</strong>
                        <ul className="mt-1 list-disc pl-4">
                          {linhas.map((l) => (
                            <li key={l}>{l}</li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-success">Nada escalado no período.</p>
                    )}
                    <div className="mt-3">
                      <DecidirPedido id={p.id} nome={nome} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Cartao>

        <Cartao titulo="Decididos recentemente">
          {decididos.length === 0 ? (
            <p>Nenhum pedido decidido ainda.</p>
          ) : (
            <ul className="divide-y divide-line">
              {decididos.map((p) => (
                <li key={p.id} className="py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-navy">{p.resident.user.name}</span>
                    <Selo status={p.status} />
                  </div>
                  <div className="text-xs text-ink-muted">
                    {periodo(p.startDate, p.endDate)} · {p.leaveType}
                  </div>
                  {p.decisionNote && <div className="text-xs text-ink-secondary">Observação: {p.decisionNote}</div>}
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      </div>
      <p className="mt-4 text-xs text-ink-muted">
        As folgas aprovadas aparecem na Escala do mês, na coluna &quot;Folga&quot; (onde a coordenação também pode adicionar), e geram alerta se houver plantão no período. Hoje é {formatarDiaCalendario(hoje)}.
      </p>
    </>
  );
}
