import {
  Bell,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarOff,
  ClipboardCheck,
  History,
  Home,
  LayoutGrid,
  MapPin,
  Search,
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
      { href: "/escalas/plantoes", rotulo: "Plantões", icone: CalendarClock },
      { href: "/escalas/minha", rotulo: "Minha escala", icone: UserRound },
      { href: "/escalas/diarias", rotulo: "Escalas diárias", icone: CalendarCheck },
      { href: "/escalas/folgas", rotulo: "Folgas", icone: CalendarOff },
      { href: "/escalas/regras-folga", rotulo: "Regras de folga", icone: SlidersHorizontal, admin: true },
      { href: "/escalas/cadastros", rotulo: "Serviços e feriados", icone: MapPin, admin: true },
    ],
  },
  { href: "/avisos", rotulo: "Avisos", icone: Bell },
  { href: "/pesquisa", rotulo: "Pesquisa", icone: Search, emBreve: true },
  { href: "/avaliacoes", rotulo: "Avaliações", icone: ClipboardCheck, emBreve: true },
  { href: "/admin/usuarios", rotulo: "Usuários", icone: Users, admin: true },
  { href: "/admin/auditoria", rotulo: "Auditoria", icone: History, admin: true },
];
