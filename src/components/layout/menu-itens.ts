import type { Acao } from "@/lib/rbac/permissoes";
import {
  Activity,
  AlarmClock,
  BarChart3,
  FileWarning,
  GraduationCap,
  ListChecks,
  MessageSquareHeart,
  Settings2,
  Stethoscope,
  TrendingUp,
  Library,
  CalendarClock,
  CalendarDays,
  ArrowLeftRight,
  ClipboardCheck,
  FlaskConical,
  History,
  Home,
  LayoutGrid,
  MapPin,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";

export type ItemMenu = {
  href: string;
  rotulo: string;
  icone: LucideIcon;
  /** Só a coordenação vê (o controle real é feito no servidor). */
  admin?: boolean;
  /** Aparece só para quem pode fazer alguma destas ações (o controle real é feito no servidor). */
  acoes?: Acao[];
  /** Módulo ainda não construído: aparece desabilitado. */
  emBreve?: boolean;
  /** Endereço de fora do Atlas: abre em outra aba. */
  externo?: boolean;
  subitens?: Omit<ItemMenu, "subitens">[];
};

/** Menu por módulos. Tudo de escala fica como subitem de "Escalas". */
export const ITENS_MENU: ItemMenu[] = [
  { href: "/", rotulo: "Início", icone: Home },
  {
    href: "/escalas",
    rotulo: "Escalas",
    icone: CalendarDays,
    subitens: [
      { href: "/escalas/rodizio", rotulo: "Quadro de rodízio", icone: LayoutGrid },
      { href: "/escalas/mes", rotulo: "Escala do mês", icone: CalendarClock },
      { href: "/escalas/minha", rotulo: "Minha escala", icone: UserRound },
      { href: "/escalas/trocas", rotulo: "Trocas", icone: ArrowLeftRight },
      // Regras de folga: fora do menu por enquanto (as folgas estão sendo lançadas à mão). A página
      // /escalas/regras-folga continua existindo; decisão definitiva pendente em docs/PLANO.md.
      // { href: "/escalas/regras-folga", rotulo: "Regras de folga", icone: SlidersHorizontal, admin: true },
      { href: "/escalas/cadastros", rotulo: "Serviços e feriados", icone: MapPin, admin: true },
    ],
  },
  {
    href: "/cientifico",
    rotulo: "Científico",
    icone: FlaskConical,
    subitens: [
      { href: "/cientifico/trabalhos", rotulo: "Trabalhos", icone: FlaskConical },
      { href: "/cientifico/biblioteca", rotulo: "Biblioteca", icone: Library },
      { href: "/cientifico/relatorios", rotulo: "Relatórios", icone: BarChart3, admin: true },
      // Simulador de anestesia alvo-controlada (projeto da coordenação, fora do Atlas).
      { href: "https://fazolimiller.github.io/tivasimulator/", rotulo: "TCIsim", icone: Activity, externo: true },
    ],
  },
  {
    href: "/desempenho",
    rotulo: "Desempenho",
    icone: TrendingUp,
    subitens: [
      {
        href: "/desempenho/historico",
        rotulo: "Histórico",
        icone: GraduationCap,
        acoes: ["desempenho.historico_proprio", "desempenho.gerenciar"],
      },
      {
        href: "/desempenho/avaliacao",
        rotulo: "Avaliação",
        icone: ClipboardCheck,
        acoes: ["desempenho.avaliar"],
      },
      { href: "/desempenho/avaliacao-pratica", rotulo: "Avaliação Prática", icone: Stethoscope, admin: true, emBreve: true },
      { href: "/desempenho/feedback", rotulo: "Feedback", icone: MessageSquareHeart },
      { href: "/desempenho/ocorrencias", rotulo: "Ocorrências", icone: FileWarning },
      { href: "/desempenho/faltas-atrasos", rotulo: "Faltas e Atrasos", icone: AlarmClock, acoes: ["faltas.registrar"] },
      { href: "/desempenho/formularios", rotulo: "Formulários", icone: ListChecks, admin: true },
      { href: "/desempenho/configuracoes", rotulo: "Quadrimestres", icone: Settings2, admin: true },
    ],
  },
  { href: "/admin/usuarios", rotulo: "Usuários", icone: Users, admin: true },
  { href: "/admin/auditoria", rotulo: "Auditoria", icone: History, admin: true },
];
