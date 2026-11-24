import Link from "next/link";
import { exigirUsuario } from "@/lib/auth/sessao";
import { podeFazer } from "@/lib/rbac/permissoes";
import { db } from "@/lib/db";
import { filtroDeAvisosVisiveis } from "@/lib/avisos-servidor";
import { Cartao, CabecalhoPagina } from "@/components/ui/cabecalho-pagina";

/**
 * Tela inicial provisória. O painel (dashboard) completo será construído em uma etapa futura;
 * por enquanto ela só traz saudação e atalhos com contadores.
 */
export default async function Inicio({ searchParams }: PageProps<"/">) {
  const { acesso } = await searchParams;
  const usuario = await exigirUsuario();
  const coordenacao = podeFazer(usuario.perfil, "folga.decidir");

  const [pedidosPendentes, avisosNaoLidos] = await Promise.all([
    coordenacao
      ? db.leaveRequest.count({ where: { origin: "REQUESTED", status: "PENDING" } })
      : db.leaveRequest.count({ where: { residentId: usuario.id, origin: "REQUESTED", status: "PENDING" } }),
    // A coordenação gerencia os avisos (não conta como "não lido").
    podeFazer(usuario.perfil, "aviso.publicar")
      ? Promise.resolve(0)
      : db.announcement.count({
          where: { AND: [await filtroDeAvisosVisiveis(usuario), { reads: { none: { userId: usuario.id } } }] },
        }),
  ]);

  const primeiroNome = usuario.nome.split(" ")[0];
  const link = "font-medium text-petrol-text underline-offset-2 hover:underline";

  return (
    <>
      <CabecalhoPagina titulo="Início" descricao={`Olá, ${primeiroNome}. Use o menu ao lado para navegar.`} />

      {acesso === "negado" && (
        <p
          role="alert"
          className="mb-4 rounded-md border border-warning/30 bg-warning/5 px-3 py-2 text-sm text-warning"
        >
          Seu perfil não tem acesso à página solicitada.
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Cartao titulo="Escala do mês">
          <Link href="/escalas/mes" className={link}>
            Abrir a escala do mês
          </Link>
          <p className="mt-1 text-xs text-ink-muted">Dá para exportar em PDF.</p>
        </Cartao>

        <Cartao titulo={coordenacao ? "Pedidos de folga" : "Meus pedidos de folga"}>
          {pedidosPendentes === 0 ? (
            "Nenhum pedido aguardando decisão."
          ) : (
            <Link href="/escalas/folgas" className={link}>
              {pedidosPendentes} pedido{pedidosPendentes > 1 ? "s" : ""} aguardando decisão
            </Link>
          )}
        </Cartao>

        <Cartao titulo="Avisos">
          <Link href="/avisos" className={link}>
            {avisosNaoLidos === 0 ? "Ver avisos" : `${avisosNaoLidos} aviso${avisosNaoLidos > 1 ? "s" : ""} para ler`}
          </Link>
        </Cartao>
      </div>

      <p className="mt-6 text-xs text-ink-muted">Em breve: um painel com os principais indicadores da residência.</p>
    </>
  );
}
