import Link from "next/link";
import { ArrowUpRight, CalendarClock, CalendarOff, FileWarning, UserRound } from "lucide-react";
import { exigirUsuario } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";
import { db } from "@/lib/db";
import { carregarAvisos } from "@/lib/avisos-servidor";
import { prazosProximos, prazosVencidos } from "@/lib/cientifico/servidor";
import { hojeBrasil } from "@/lib/datas";
import { pendenciasDesempenho } from "@/lib/desempenho/pendencias";
import { CabecalhoPagina } from "@/components/ui/cabecalho-pagina";
import { PainelAvisos } from "@/components/avisos/painel-avisos";

/**
 * Tela inicial provisória. O painel (dashboard) completo será construído em uma etapa futura;
 * por enquanto ela traz a saudação, atalhos e o painel flutuante de avisos.
 */
export default async function Inicio({ searchParams }: PageProps<"/">) {
  const { acesso } = await searchParams;
  const usuario = await exigirUsuario();
  const coordenacao = podeFazer(usuario.perfil, "folga.decidir");
  const ehResidente = podeFazer(usuario.perfil, "folga.pedir");

  const responderOcorrencias = podeFazer(usuario.perfil, "ocorrencia.responder");
  const [pedidosPendentes, avisos, prazosCientifico, proximosCientifico, desempenho, ocorrenciasAbertas] = await Promise.all([
    coordenacao
      ? db.leaveRequest.count({ where: { origin: "REQUESTED", status: "PENDING" } })
      : db.leaveRequest.count({ where: { residentId: usuario.id, origin: "REQUESTED", status: "PENDING" } }),
    carregarAvisos(usuario),
    prazosVencidos(usuario.id, usuario.perfil),
    prazosProximos(usuario.id, usuario.perfil),
    pendenciasDesempenho(usuario.id, usuario.perfil, hojeBrasil()),
    responderOcorrencias ? db.occurrence.count({ where: { status: "OPEN" } }) : Promise.resolve(0),
  ]);
  // Avaliação e Feedback: prazo vencido junto dos prazos vencidos; em aberto junto dos próximos.
  const prazos = [...desempenho.vencidas, ...prazosCientifico];
  const proximos = [...desempenho.abertas, ...proximosCientifico];

  const primeiroNome = usuario.nome.split(" ")[0];

  const atalhos = [
    {
      href: "/escalas/mes",
      icone: CalendarClock,
      titulo: "Escala do mês",
      texto: "Plantões, escalas diárias e folgas. Dá para exportar em PDF.",
    },
    ...(ehResidente
      ? [{ href: "/escalas/minha", icone: UserRound, titulo: "Minha escala", texto: "Seus estágios, plantões e folgas já publicados." }]
      : []),
    {
      href: "/escalas/folgas",
      icone: CalendarOff,
      titulo: coordenacao ? "Pedidos de folga" : "Folgas",
      texto:
        pedidosPendentes === 0
          ? coordenacao
            ? "Nenhum pedido aguardando decisão."
            : "Peça folga ou a troca de uma folga planejada."
          : `${pedidosPendentes} pedido${pedidosPendentes > 1 ? "s" : ""} aguardando decisão.`,
      destaque: pedidosPendentes > 0,
    },
    ...(responderOcorrencias
      ? [
          {
            href: "/desempenho/ocorrencias",
            icone: FileWarning,
            titulo: "Ocorrências",
            texto:
              ocorrenciasAbertas === 0
                ? "Nenhuma ocorrência aguardando resposta."
                : `${ocorrenciasAbertas} ocorrência${ocorrenciasAbertas > 1 ? "s" : ""} aguardando resposta.`,
            destaque: ocorrenciasAbertas > 0,
          },
        ]
      : []),
  ];

  return (
    <>
      <CabecalhoPagina titulo="Início" descricao={`Olá, ${primeiroNome}. Aqui está o essencial de hoje.`} />

      {acesso === "negado" && (
        <p
          role="alert"
          className="mb-6 rounded-xl border border-warning/30 bg-warning/5 px-4 py-3 text-sm text-warning"
        >
          Seu perfil não tem acesso à página solicitada.
        </p>
      )}

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_25rem]">
        {/* No celular os avisos vêm primeiro; no computador ficam num painel à direita. */}
        <div className="order-2 lg:order-1">
          <ul className="grid gap-4 sm:grid-cols-2">
            {atalhos.map(({ href, icone: Icone, titulo, texto, destaque }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="group flex h-full flex-col rounded-2xl border border-line bg-surface p-5 shadow-card hover:-translate-y-0.5 hover:border-petrol/40 hover:shadow-realce"
                >
                  <span className="flex items-center justify-between">
                    <span
                      className={`grid h-10 w-10 place-items-center rounded-xl ${
                        destaque ? "bg-warning/10 text-warning" : "bg-active text-petrol-text"
                      }`}
                    >
                      <Icone size={20} strokeWidth={1.6} aria-hidden="true" />
                    </span>
                    <ArrowUpRight
                      size={18}
                      aria-hidden="true"
                      className="text-ink-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-petrol-text"
                    />
                  </span>
                  <span className="mt-4 text-base font-semibold tracking-tight text-navy">{titulo}</span>
                  <span className={`mt-1 text-sm leading-relaxed ${destaque ? "font-medium text-warning" : "text-ink-secondary"}`}>
                    {texto}
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <p className="mt-8 text-xs text-ink-muted">Em breve: um painel com os principais indicadores da residência.</p>
        </div>

        <div className="order-1 lg:order-2">
          <PainelAvisos itens={avisos} prazos={prazos} proximos={proximos} coordenacao={podeFazer(usuario.perfil, "aviso.publicar")} />
        </div>
      </div>
    </>
  );
}
