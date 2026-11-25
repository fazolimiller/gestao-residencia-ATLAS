import { AppShell } from "@/components/layout/app-shell";
import { exigirUsuario } from "@/lib/auth/sessao";
import { db } from "@/lib/db";
import { formatarDiaCalendario, hojeDia } from "@/lib/datas";
import { ROTULO_ETAPA, pendenciasDoUsuario } from "@/lib/cientifico/regras";

const FORMATO = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export default async function LayoutApp({ children }: LayoutProps<"/">) {
  const usuario = await exigirUsuario();

  const hoje = hojeDia();
  const [recentes, naoLidas, projetosDoUsuario] = await Promise.all([
    db.notification.findMany({
      where: { userId: usuario.id },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: { id: true, message: true, link: true, readAt: true, createdAt: true },
    }),
    db.notification.count({ where: { userId: usuario.id, readAt: null } }),
    // Pendências de prazo dos trabalhos em que a pessoa é responsável ou orientadora.
    db.project.findMany({
      where: {
        situation: "ACTIVE",
        members: { some: { userId: usuario.id, role: { in: ["LEAD", "ADVISOR"] } } },
        OR: [
          { dueDate: { lt: hoje } },
          { steps: { some: { plannedDate: { lt: hoje }, state: { in: ["PENDING", "IN_PROGRESS"] } } } },
        ],
      },
      select: {
        id: true,
        title: true,
        situation: true,
        dueDate: true,
        members: { select: { userId: true, role: true } },
        steps: { select: { stage: true, state: true, plannedDate: true } },
      },
      take: 100,
    }),
  ]);
  const pendencias = pendenciasDoUsuario(
    usuario.id,
    projetosDoUsuario.map((p) => ({ id: p.id, title: p.title, situation: p.situation, dueDate: p.dueDate, members: p.members, steps: p.steps })),
    hoje,
  ).map((p) => ({
    chave: `${p.projetoId}:${p.tipo}:${p.etapa ?? "projeto"}`,
    mensagem:
      p.tipo === "PROJETO"
        ? `Prazo vencido em ${formatarDiaCalendario(p.dataPrevista)}: ${p.titulo}`
        : `Etapa "${ROTULO_ETAPA[p.etapa!]}" atrasada desde ${formatarDiaCalendario(p.dataPrevista)}: ${p.titulo}`,
    link: `/cientifico/trabalhos/${p.projetoId}`,
  }));

  return (
    <AppShell
      usuario={{ nome: usuario.nome, perfil: usuario.perfil }}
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
