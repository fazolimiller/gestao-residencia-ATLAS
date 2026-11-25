import {
  BarChart3,
  Library,
  CalendarClock,
  CalendarDays,
  CalendarOff,
  ClipboardCheck,
  FlaskConical,
  History,
  Home,
  LayoutGrid,
  MapPin,
  SlidersHorizontal,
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
  /** Módulo ainda não construído: aparece desabilitado. */
  emBreve?: boolean;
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
      { href: "/escalas/folgas", rotulo: "Folgas", icone: CalendarOff },
      { href: "/escalas/regras-folga", rotulo: "Regras de folga", icone: SlidersHorizontal, admin: true },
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
    ],
  },
  { href: "/avaliacoes", rotulo: "Avaliações", icone: ClipboardCheck, emBreve: true },
  { href: "/admin/usuarios", rotulo: "Usuários", icone: Users, admin: true },
  { href: "/admin/auditoria", rotulo: "Auditoria", icone: History, admin: true },
];
