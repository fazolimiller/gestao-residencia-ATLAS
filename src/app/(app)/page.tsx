import Link from "next/link";
import { exigirUsuario } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";
import { filtroDeAvisosVisiveis } from "@/lib/avisos-servidor";
import { db } from "@/lib/db";
import { formatarDiaCalendario } from "@/lib/datas";
import { ROTULO_TIPO_PLANTAO } from "@/lib/escala/descricao";
import { paraDate } from "@/lib/escala/servico";
import { Cartao, CabecalhoPagina } from "@/components/ui/cabecalho-pagina";

export default async function Inicio({ searchParams }: PageProps<"/">) {
  const { acesso } = await searchParams;
  const usuario = await exigirUsuario();
  const hoje = paraDate(new Date().toISOString().slice(0, 10));

  const filtroAvisos = await filtroDeAvisosVisiveis(usuario);
  const [plantoes, estagioAtual, pedidosPendentes, avisosNaoLidos] = await Promise.all([
    db.shiftAssignment.findMany({
      where: { residentId: usuario.id, status: "PUBLISHED", shift: { date: { gte: hoje } } },
      orderBy: { shift: { date: "asc" } },
      take: 3,
      select: { id: true, shift: { select: { date: true, kind: true } } },
    }),
    db.rotation.findFirst({
      where: { residentId: usuario.id, startDate: { lte: hoje }, endDate: { gte: hoje } },
      select: { type: true, endDate: true, site: { select: { name: true } } },
    }),
    // Coordenação: pedidos aguardando decisão. Residente: os próprios pedidos pendentes.
    podeFazer(usuario.perfil, "folga.decidir")
      ? db.leaveRequest.count({ where: { origin: "REQUESTED", status: "PENDING" } })
      : db.leaveRequest.count({ where: { residentId: usuario.id, origin: "REQUESTED", status: "PENDING" } }),
    // A coordenação gerencia os avisos (não conta como "não lido").
    podeFazer(usuario.perfil, "aviso.publicar")
      ? Promise.resolve(0)
      : db.announcement.count({ where: { AND: [filtroAvisos, { reads: { none: { userId: usuario.id } } }] } }),
  ]);

  return (
    <>
      <CabecalhoPagina
        titulo="Início"
        descricao="Resumo dos seus plantões, folgas e avisos."
      />
      {acesso === "negado" && (
        <p
          role="alert"
          className="mb-4 rounded-md border border-warning/30 bg-warning/5 px-3 py-2 text-sm text-warning"
        >
          Seu perfil não tem acesso à página solicitada.
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Cartao titulo="Próximos plantões">
          {plantoes.length === 0 ? (
            "Nenhum plantão escalado por enquanto."
          ) : (
            <ul className="flex flex-col gap-1.5">
              {plantoes.map((a) => (
                <li key={a.id}>
                  {formatarDiaCalendario(a.shift.date)} · {ROTULO_TIPO_PLANTAO[a.shift.kind]}
                </li>
              ))}
            </ul>
          )}
        </Cartao>
        <Cartao titulo="Estágio atual">
          {estagioAtual
            ? `${estagioAtual.type === "VACATION" ? "Férias" : estagioAtual.site?.name} até ${formatarDiaCalendario(estagioAtual.endDate)}.`
            : "Sem estágio ou férias em andamento."}
        </Cartao>
        <Cartao titulo="Folgas pendentes">
          {pedidosPendentes === 0 ? (
            "Nenhuma folga aguardando decisão."
          ) : (
            <Link href="/escalas/folgas" className="font-medium text-petrol-text underline-offset-2 hover:underline">
              {pedidosPendentes} pedido{pedidosPendentes > 1 ? "s" : ""} aguardando decisão
            </Link>
          )}
        </Cartao>
        <Cartao titulo="Avisos não lidos">
          {avisosNaoLidos === 0 ? (
            "Você não tem avisos novos."
          ) : (
            <Link href="/avisos" className="font-medium text-petrol-text underline-offset-2 hover:underline">
              {avisosNaoLidos} aviso{avisosNaoLidos > 1 ? "s" : ""} para ler
            </Link>
          )}
        </Cartao>
      </div>
    </>
  );
}
