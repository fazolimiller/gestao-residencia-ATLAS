import { AppShell } from "@/components/layout/app-shell";
import { exigirUsuario } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { notificacaoVigente } from "@/lib/notificacoes";
import { prazosVencidos } from "@/lib/cientifico/servidor";
import { hojeBrasil } from "@/lib/datas";
import { pendenciasDesempenho } from "@/lib/desempenho/pendencias";
import { contarPendentesFaltas } from "@/lib/desempenho/faltas-consultas";
import { podeFazer } from "@/lib/rbac/permissoes";
import { aplicarViradaSePreciso } from "@/lib/virada-servidor";
import { aplicarRetencaoSePreciso } from "@/lib/retencao-servidor";

const FORMATO = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export default async function LayoutApp({ children }: LayoutProps<"/">) {
  // Virada do ano (01/03): aplicada uma vez por ciclo, no primeiro acesso. Uma falha aqui não pode
  // derrubar a página; a próxima visita tenta de novo.
  try {
    await aplicarViradaSePreciso();
  } catch (e) {
    console.error("Falha ao aplicar a virada do ano:", e instanceof Error ? e.message : e);
  }
  // Retenção de dados (10 anos): uma vez por dia, no primeiro acesso. Uma falha também não derruba a página.
  try {
    await aplicarRetencaoSePreciso();
  } catch (e) {
    console.error("Falha ao aplicar a retenção de dados:", e instanceof Error ? e.message : e);
  }
  const usuario = await exigirUsuario();

  const vigente = notificacaoVigente(new Date());
  const [recentes, naoLidas, prazos, desempenho, faltasPendentes] = await Promise.all([
    db.notification.findMany({
      where: { userId: usuario.id, ...vigente },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: { id: true, message: true, link: true, readAt: true, createdAt: true },
    }),
    db.notification.count({ where: { userId: usuario.id, readAt: null, ...vigente } }),
    prazosVencidos(usuario.id, usuario.perfil),
    pendenciasDesempenho(usuario.id, usuario.perfil, hojeBrasil()),
    podeFazer(usuario.perfil, "faltas.apreciar") ? contarPendentesFaltas() : Promise.resolve(0),
  ]);
  // No sino: prazos vencidos do Científico e Avaliação/Feedback com prazo vencido.
  const pendencias = [...desempenho.vencidas, ...prazos];

  return (
    <AppShell
      usuario={{ nome: usuario.nome, perfil: usuario.perfil, foto: usuario.foto }}
      contadores={{ "/desempenho/faltas-atrasos": faltasPendentes }}
      notificacoes={{
        naoLidas,
        pendencias,
        itens: recentes.map((n) => ({
          id: n.id,
          mensagem: n.message,
          link: n.link,
          lida: n.readAt !== null,
          quando: FORMATO.format(n.createdAt),
        })),
      }}
    >
      {children}
    </AppShell>
  );
}
